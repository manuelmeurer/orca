import type { Translate } from '@/i18n/use-translate'
import type { ArchiveHookFailureSummary } from '../../../../../../shared/worktree/removal/archive-hook-failure-summary'

export function getArchiveHookFailureHeadline(
  failure: ArchiveHookFailureSummary,
  t: Translate
): string {
  return failure.exitCode === null
    ? t(
        'worktree.delete.archiveFailed.unconfirmed',
        "The archive script never reported that it finished, so the workspace wasn't deleted."
      )
    : t(
        'worktree.delete.archiveFailed.exited',
        "The archive script failed (exit {{exitCode}}), so the workspace wasn't deleted.",
        { exitCode: failure.exitCode }
      )
}
