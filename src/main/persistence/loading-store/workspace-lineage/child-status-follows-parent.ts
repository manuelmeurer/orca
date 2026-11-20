import type { WorktreeMeta } from '../../../../shared/worktree/meta-types'
import type { WorkspaceStatus } from '../../../../shared/worktree/types'
import type { HostWorktreeTarget } from '../../../../shared/worktree/host-qualified-identity'
import {
  descendantWorktreeIds,
  parentWorkspaceStatus,
  workspaceStatusOf
} from '../../../runtime/workspaces/lineage/child-worktree-rules'
import type { StoreRuntimeState } from '../store-runtime-state'
import type { WriteSchedulingOperations } from '../profile-writing/write-scheduling'
import {
  getAllWorktreeMetaForHost,
  setWorktreeMetaForHost
} from '../worktree-metadata/worktree-identity-metadata'
import type { WorktreeMetaUpdateInput } from '../worktree-metadata/worktree-meta-write-normalization'

// Custom rule: a child always has its parent's workspace status. Kept where metadata is saved,
// so every write path follows it and no save order matters.

type Runtime = Pick<StoreRuntimeState, 'state'>

function statusOfParent(runtime: Runtime, target: HostWorktreeTarget): WorkspaceStatus | undefined {
  const metaById = getAllWorktreeMetaForHost(runtime, target.hostId)
  return parentWorkspaceStatus(runtime.state.worktreeLineageById, metaById, target.id)
}

/** A create at a reused path rotates the instance, which cuts the old row's parent link. */
function rotatesInstance(
  runtime: Runtime,
  target: HostWorktreeTarget,
  meta: WorktreeMetaUpdateInput
): boolean {
  return (
    meta.instanceId !== undefined &&
    meta.instanceId !== getAllWorktreeMetaForHost(runtime, target.hostId)[target.id]?.instanceId
  )
}

/** Follow-up writes after the main one is saved: one that fails must not fail that write. */
function writeStatus(
  runtime: Runtime,
  scheduling: WriteSchedulingOperations,
  target: HostWorktreeTarget,
  worktreeId: string,
  workspaceStatus: WorkspaceStatus
): void {
  try {
    setWorktreeMetaForHost(runtime, scheduling, worktreeId, target.hostId, { workspaceStatus })
  } catch (error) {
    console.error('[worktree-meta] parent status could not be copied:', error)
  }
}

/** Every level, archived worktrees included: an unarchived or older nested worktree must already
 * sit in its parent's column. */
function writeStatusBelow(
  runtime: Runtime,
  scheduling: WriteSchedulingOperations,
  target: HostWorktreeTarget,
  workspaceStatus: WorkspaceStatus
): void {
  const metaById = getAllWorktreeMetaForHost(runtime, target.hostId)
  for (const id of descendantWorktreeIds(runtime.state.worktreeLineageById, metaById, target.id)) {
    if (workspaceStatusOf(metaById[id]) !== workspaceStatus) {
      writeStatus(runtime, scheduling, target, id, workspaceStatus)
    }
  }
}

/** A child's status write takes its parent's status; a status write reaches everything below. */
export function setWorktreeMetaFollowingParent(
  runtime: Runtime,
  scheduling: WriteSchedulingOperations,
  target: HostWorktreeTarget,
  meta: WorktreeMetaUpdateInput
): WorktreeMeta {
  if (meta.workspaceStatus === undefined) {
    return setWorktreeMetaForHost(runtime, scheduling, target.id, target.hostId, meta)
  }
  const parentStatus = rotatesInstance(runtime, target, meta)
    ? undefined
    : statusOfParent(runtime, target)
  const workspaceStatus = parentStatus ?? meta.workspaceStatus
  const updated = setWorktreeMetaForHost(runtime, scheduling, target.id, target.hostId, {
    ...meta,
    workspaceStatus
  })
  writeStatusBelow(runtime, scheduling, target, workspaceStatus)
  return updated
}

/** A new parent link brings the child, and anything below it, into the parent's status. */
export function followParentStatus(
  runtime: Runtime,
  scheduling: WriteSchedulingOperations,
  target: HostWorktreeTarget
): void {
  const workspaceStatus = statusOfParent(runtime, target)
  if (workspaceStatus === undefined) {
    return
  }
  const current = getAllWorktreeMetaForHost(runtime, target.hostId)[target.id]
  if (workspaceStatusOf(current) !== workspaceStatus) {
    writeStatus(runtime, scheduling, target, target.id, workspaceStatus)
  }
  writeStatusBelow(runtime, scheduling, target, workspaceStatus)
}
