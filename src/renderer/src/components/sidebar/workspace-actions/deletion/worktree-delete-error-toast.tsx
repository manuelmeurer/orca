import { toast } from 'sonner'
import { summarizeArchiveHookFailure } from '../../../../../../shared/worktree/removal/archive-hook-failure-summary'
import { WorktreeDeleteErrorText } from './WorktreeDeleteErrorText'

let shownErrorCount = 0

/** An error toast for a failed delete without a retry choice; one with Details stays until dismissed. */
export function showWorktreeDeleteErrorToast(title: string, error: string): void {
  if (!summarizeArchiveHookFailure(error)) {
    toast.error(title, { description: error })
    return
  }
  const id = `worktree-delete-error:${++shownErrorCount}`
  toast.error(title, {
    id,
    description: <WorktreeDeleteErrorText error={error} toastId={id} />,
    duration: Infinity
  })
}
