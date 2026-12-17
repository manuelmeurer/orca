import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { resolveQualifiedWorktreeExecutionOwner } from '@/lib/workspace/ownership/qualified-worktree-execution-owner'
import { selectWorktreeCreationSurfaceShown } from '@/lib/workspace/creation/worktree-creation-surface'
import { findRepoOfTwinSafeWorktree } from '@/store/repos/repo-host-identity'
import type { AppState } from '@/store/types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { isFolderRepo } from '../../../../../../shared/repository/repo-kind'
import { parseWorkspaceKey } from '../../../../../../shared/workspace/identity/workspace-scope'
import { runWorktreeContextMenuDeleteIntent } from '../context-menu/worktree-context-menu-delete-intent'
import { toWorktreeDeleteIdentities } from './worktree-delete-request'
import { getDeleteStateForWorktreeHost } from '@/store/slices/worktrees/teardown/worktree-delete-state-host-match'

type ActiveWorkspaceDeleteState = Pick<
  AppState,
  | 'activeModal'
  | 'activeWorktreeId'
  | 'activeWorkspaceExecutionHostId'
  | 'activeView'
  | 'activePendingCreationId'
  | 'pendingWorktreeCreations'
  | 'startPages'
  | 'repos'
  | 'deleteStateByWorktreeId'
  | 'worktreesByRepo'
>

/** The Git worktree shown in the main area; sidebar selection and focus never pick the target. */
export function selectActiveWorkspaceDeleteTarget(
  state: ActiveWorkspaceDeleteState
): Worktree | null {
  if (
    state.activeModal !== 'none' ||
    state.activeView !== 'terminal' ||
    !state.activeWorktreeId ||
    // Why: folder (non-Git) workspaces have no worktree to remove; upstream removes them without a dialog.
    parseWorkspaceKey(state.activeWorktreeId)?.type === 'folder' ||
    selectWorktreeCreationSurfaceShown(state)
  ) {
    return null
  }
  const worktree = resolveQualifiedWorktreeExecutionOwner(
    selectWorktreesByRepo(state),
    state.repos,
    state.activeWorktreeId,
    state.activeWorkspaceExecutionHostId
  )?.worktree
  const repo = worktree && findRepoOfTwinSafeWorktree(state.repos, worktree)
  return worktree &&
    !worktree.isMainWorktree &&
    // A project that can't be told apart may be a folder, so it keeps its workspace.
    repo &&
    !isFolderRepo(repo) &&
    !getDeleteStateForWorktreeHost(worktree, state.deleteStateByWorktreeId)?.isDeleting
    ? worktree
    : null
}

/** Global Mod+Shift+Backspace; honors the delete-confirmation preference like the context menu. */
export function deleteActiveWorkspaceFromShortcut(state: ActiveWorkspaceDeleteState): boolean {
  const worktree = selectActiveWorkspaceDeleteTarget(state)
  if (!worktree) {
    return false
  }
  const [identity] = toWorktreeDeleteIdentities([worktree])
  runWorktreeContextMenuDeleteIntent({ kind: 'worktree', worktree: identity })
  return true
}
