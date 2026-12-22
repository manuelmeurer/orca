// A successful archive hook is a precondition for stop/delete mutations (#19334).

/** Clients must wait beyond this deadline; otherwise they report failure while the host can still finish the hook and delete (#19334). */
export const ARCHIVE_HOOK_TIMEOUT_MS = 120_000

/** Allow unbounded Git deletion and the host’s two-at-a-time queue after any hook deadline. A client timeout is not proof removal failed; settle from host listings. */
/** A nested delete removes each listed worktree in turn before replying. */
export function worktreeRemovalReplyTimeoutMs(runsArchiveHook: boolean, worktreeCount = 1): number {
  return ((runsArchiveHook ? ARCHIVE_HOOK_TIMEOUT_MS : 0) + 180_000) * Math.max(1, worktreeCount)
}

/** RPC/CLI error code for a removal refused because the repo's archive hook did not succeed. */
export const ARCHIVE_HOOK_FAILED_REMOVAL_CODE = 'worktree_archive_hook_failed'

export const ARCHIVE_HOOK_FAILED_REMOVAL_PREFIX = 'Archive hook failed for worktree:'

// Name both desktop and CLI waivers so each surface offers an actionable override.
const ARCHIVE_HOOK_OVERRIDE_HINT =
  'Nothing was stopped, deleted or deregistered. Fix the hook and retry, or delete anyway with an explicit waiver — "Delete Anyway" in the app, or --allow-failed-archive-hook on the CLI.'

/** exited requires an observed nonzero exit. Spawn failure, timeout or lost host contact is unverifiable; both block removal. Use the UnstoppedPtyVerdict vocabulary (docs/agents-md-refs/ssh-execution-boundary.md). */
type ArchiveHookOutcome = 'exited' | 'unverifiable'

type ArchiveHookFailure = {
  worktreePath: string
  outcome: ArchiveHookOutcome
  /** Only ever set for `exited` — an absent code is not a zero code. */
  exitCode?: number
  output: string
}

/** What a caller sees when the failure was explicitly overridden instead of blocking. */
export type ArchiveHookOverride = ArchiveHookFailure & { overridden: true }

/** Why a configured archive hook was not attempted before deletion finished. `checkout-only`: the
 *  project root, which removal reads, has no orca.yaml; the deleted checkout's named the script. */
type ArchiveHookSkipReason = 'skipped' | 'checkout-missing' | 'not-attempted' | 'checkout-only'

export type ArchiveHookSkipped = {
  reason: ArchiveHookSkipReason
}

export class WorktreeArchiveHookFailedError extends Error {
  readonly code = ARCHIVE_HOOK_FAILED_REMOVAL_CODE
  readonly data: ArchiveHookFailure

  constructor(failure: ArchiveHookFailure) {
    super(formatArchiveHookFailure(failure))
    this.name = 'WorktreeArchiveHookFailedError'
    this.data = failure
  }
}

function describeArchiveHookVerdict(failure: ArchiveHookFailure): string {
  return failure.outcome === 'exited'
    ? `exited ${failure.exitCode}`
    : 'outcome unverifiable (the hook never reported an exit)'
}

export function formatArchiveHookFailure(failure: ArchiveHookFailure): string {
  const output = failure.output.trim()
  return [
    `${ARCHIVE_HOOK_FAILED_REMOVAL_PREFIX} ${failure.worktreePath} — ${describeArchiveHookVerdict(failure)}.`,
    ARCHIVE_HOOK_OVERRIDE_HINT,
    ...(output ? [output] : [])
  ].join(' ')
}

/** The waived case did remove the checkout; never reuse the refusal’s "Nothing was stopped, deleted or deregistered" message. */
export function formatArchiveHookOverride(override: ArchiveHookOverride): string {
  const output = override.output.trim()
  return [
    `Archive hook failed for worktree: ${override.worktreePath} — ${describeArchiveHookVerdict(override)}.`,
    'Deleted anyway because the failure was explicitly waived; nothing was archived.',
    ...(output ? [output] : [])
  ].join(' ')
}

/** Recognise the refusal on a surface that only has the message, e.g. a renderer toast. */
export function isArchiveHookRemovalError(error: string): boolean {
  return error.includes(ARCHIVE_HOOK_FAILED_REMOVAL_PREFIX)
}

// Clients recognize this text at the start of the error to translate it.
export const ARCHIVE_HOOK_CHANGED_REMOVAL_ERROR =
  "Archive script didn't run: orca.yaml changed after you approved it. The workspace was kept. Delete it again to review the new script."

// What a nested delete appends to the refusal, on the output's last line: nested-worktree-removal-plan.ts and branchRecoveryWarning.
const NESTED_REMOVAL_CONTEXT =
  /(?:^| )((?:Could not delete nested worktree |Branches kept after (?:earlier|nested) deletions: |Git restored the tip of "[^"\n]+" after deletion\. |Local branch "[^"\n]+" is missing after deletion\. |Orca couldn't confirm the restoration of "[^"\n]+" at )[^\n]*\.)$/

export type ParsedArchiveHookFailure = {
  exitCode: number | null
  refusal: string
  output: string
  /** The nested worktree that failed and the branches already kept or recovered; null for a plain delete. */
  context: string | null
}

/** Splits formatArchiveHookFailure's text, the only form that reaches the renderer. Null for unknown wording; check that the error is a refusal first. */
export function parseArchiveHookFailure(error: string): ParsedArchiveHookFailure | null {
  const start = error.indexOf(ARCHIVE_HOOK_FAILED_REMOVAL_PREFIX)
  const hintStart = error.indexOf(ARCHIVE_HOOK_OVERRIDE_HINT, start)
  if (start === -1 || hintStart === -1) {
    return null
  }
  const outputStart = hintStart + ARCHIVE_HOOK_OVERRIDE_HINT.length
  const exited = / — exited (-?\d+)\.\s*$/.exec(error.slice(start, hintStart))
  const rest = error.slice(outputStart).trim()
  const nested = NESTED_REMOVAL_CONTEXT.exec(rest)
  return {
    exitCode: exited ? Number(exited[1]) : null,
    refusal: error.slice(0, outputStart).trim(),
    output: nested ? rest.slice(0, nested.index).trimEnd() : rest,
    context: nested ? nested[1] : null
  }
}

/** Shape both the local and the SSH archive runners answer with. */
export type ArchiveHookRunResult = {
  success: boolean
  output: string
  /** Omitted whenever no exit was observed, which classifies the failure as `unverifiable`. */
  exitCode?: number
}

export function classifyArchiveHookFailure(
  worktreePath: string,
  result: ArchiveHookRunResult
): ArchiveHookFailure {
  return {
    worktreePath,
    outcome: typeof result.exitCode === 'number' ? 'exited' : 'unverifiable',
    ...(typeof result.exitCode === 'number' ? { exitCode: result.exitCode } : {}),
    output: result.output
  }
}
