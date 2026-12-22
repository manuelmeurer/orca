import { cloneElement, isValidElement, useCallback, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import { CopyTextButton } from '@/components/clipboard/CopyTextButton'
import { DialogDisclosure } from '@/components/ui/dialog-parts'
import { useToastHeightChange } from '@/components/ui/toast-height-change'
import { useTranslate } from '@/i18n/use-translate'
import { summarizeArchiveHookFailure } from '../../../../../../shared/worktree/removal/archive-hook-failure-summary'
import { getArchiveHookFailureHeadline } from './archive-hook-failure-copy'

/** Sonner measures a toast only when it is shown; only error toasts carry Details. */
function remeasureErrorToast(id: string): void {
  const live = toast.getToasts().find((entry) => entry.id === id)
  if (live && 'title' in live && isValidElement(live.description)) {
    toast.error(live.title, { id, description: cloneElement(live.description) })
  }
}

/** A delete error as plain text; a failed archive script with long output shows its cause, the rest under Details. */
export function WorktreeDeleteErrorText({
  error,
  toastId
}: {
  error: string
  /** The toast showing this error, which must grow when Details opens. */
  toastId?: string
}): React.JSX.Element {
  const t = useTranslate()
  const failure = useMemo(() => summarizeArchiveHookFailure(error), [error])
  const ref = useRef<HTMLDivElement>(null)
  const remeasure = useCallback(() => {
    if (toastId) {
      remeasureErrorToast(toastId)
    }
  }, [toastId])
  useToastHeightChange(ref, toastId ? remeasure : undefined)
  if (!failure) {
    return <span className="block min-w-0 break-words">{error}</span>
  }
  return (
    <div
      ref={ref}
      className="flex min-w-0 flex-col gap-1.5"
      // Sonner would start a swipe; elsewhere the event must reach Radix's outside-press tracking.
      onPointerDown={toastId ? (event) => event.stopPropagation() : undefined}
    >
      <span className="break-words">{getArchiveHookFailureHeadline(failure, t)}</span>
      {failure.highlights.map((line) => (
        <code key={line} className="line-clamp-3 select-text break-words font-mono text-xs">
          {line}
        </code>
      ))}
      <DialogDisclosure label={t('worktree.delete.errorDetails', 'Details')} variant="code">
        <div className="sticky top-0 float-right">
          <CopyTextButton
            text={failure.details}
            label={t('worktree.delete.copyErrorDetails', 'Copy details')}
            variant="outline"
          />
        </div>
        <pre className="select-text whitespace-pre-wrap break-words font-mono">
          {failure.details}
        </pre>
      </DialogDisclosure>
    </div>
  )
}
