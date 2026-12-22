import { describe, expect, it } from 'vitest'
import { summarizeArchiveHookFailure } from '#shared/worktree/removal/archive-hook-failure-summary'
import { WorktreeArchiveHookFailedError } from '#shared/worktree/removal/archive-hook-removal-gate'
import { errorMessage } from '#shared/errors/error-message'
import type { GitWorktreeInfo } from '#shared/worktree/types'
import { branchRecoveryWarning } from '../../git/worktrees/removal/branch-recovery-error'
import {
  removeNestedWorktreePlanChildren,
  withNestedBranchContext
} from './nested-worktree-removal-plan'

const OUTPUT = [
  'NoMethodError: undefined method',
  '  frame 1',
  '  frame 2',
  'bash: /bin/teardown: No such file or directory',
  'Command failed with exit code 127.'
].join('\n')
const HIGHLIGHTS = [
  'NoMethodError: undefined method',
  'bash: /bin/teardown: No such file or directory'
]

function archiveFailure(worktreePath: string, output = OUTPUT): Error {
  return new WorktreeArchiveHookFailedError({
    worktreePath,
    outcome: 'exited',
    exitCode: 127,
    output
  })
}

function worktree(path: string): GitWorktreeInfo {
  return { path, head: '1111111', branch: 'refs/heads/x', isBare: false, isMainWorktree: false }
}

/** The message a nested delete sends when its last child's archive script fails. */
async function nestedFailure(keptBranches: string[], output?: string): Promise<string> {
  const kept = keptBranches.map((branchName) => ({
    child: worktree(`/w/parent/${branchName}`),
    branchName
  }))
  const failing = worktree('/w/parent/child')
  const error = await removeNestedWorktreePlanChildren(
    'repo-1',
    [...kept.map(({ child }) => child), failing, worktree('/w/parent')],
    async (_id, child) => {
      const branch = kept.find((item) => item.child === child)
      if (!branch) {
        throw archiveFailure(child.path, output)
      }
      return { preservedBranch: { branchName: branch.branchName, head: '1111111' } }
    }
  ).catch((reason: unknown) => reason)
  return errorMessage(error)
}

// The real producers, so a change to their wording fails here instead of hiding text.
describe('summarizeArchiveHookFailure on nested deletes', () => {
  it('keeps the nested worktree trailer out of the last output line and in the details', async () => {
    const context = 'Could not delete nested worktree /w/parent/child.'
    const summary = summarizeArchiveHookFailure(await nestedFailure([]))
    expect(summary).toMatchObject({ exitCode: 127, highlights: HIGHLIGHTS, context })
    expect(summary?.details.endsWith(`${OUTPUT}\n\n${context}`)).toBe(true)
  })

  it('keeps the branches kept after earlier deletions', async () => {
    const context =
      'Could not delete nested worktree /w/parent/child. Branches kept after earlier deletions: a, b.'
    const summary = summarizeArchiveHookFailure(await nestedFailure(['a', 'b']))
    expect(summary).toMatchObject({ highlights: HIGHLIGHTS, context })
    expect(summary?.details.endsWith(`${OUTPUT}\n\n${context}`)).toBe(true)
  })

  it("keeps the branches kept when the parent's own archive script fails", () => {
    const context = 'Branches kept after nested deletions: a, b.'
    const error = withNestedBranchContext(archiveFailure('/w/parent'), {
      nestedPreservedBranches: [
        { worktreeId: 'repo-1::/w/parent/a', branchName: 'a', head: '1111111' },
        { worktreeId: 'repo-1::/w/parent/b', branchName: 'b', head: '1111111' }
      ]
    })
    const summary = summarizeArchiveHookFailure(errorMessage(error))
    expect(summary).toMatchObject({ highlights: HIGHLIGHTS, context })
    expect(summary?.details.endsWith(`${OUTPUT}\n\n${context}`)).toBe(true)
  })

  it.each(['restored', 'missing', 'unconfirmed'] as const)(
    'keeps a %s branch recovery warning out of the last output line',
    (status) => {
      const recovery = { branchName: 'a', head: '1111111', status }
      const context = branchRecoveryWarning(recovery)
      const error = withNestedBranchContext(archiveFailure('/w/parent'), {
        nestedBranchRecoveries: [{ worktreeId: 'repo-1::/w/parent/a', ...recovery }]
      })
      const summary = summarizeArchiveHookFailure(errorMessage(error))
      expect(summary).toMatchObject({ highlights: HIGHLIGHTS, context })
      expect(summary?.details.endsWith(`${OUTPUT}\n\n${context}`)).toBe(true)
    }
  )

  it('shows a short or silent failure whole, trailer included', async () => {
    expect(summarizeArchiveHookFailure(await nestedFailure(['a'], 'boom'))).toBeNull()
    expect(summarizeArchiveHookFailure(await nestedFailure([], ''))).toBeNull()
  })
})
