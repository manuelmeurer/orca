import { stripAnsiEscapeSequences } from '../../terminal/protocol/escape/ansi-escape-sequences'
import {
  ARCHIVE_HOOK_FAILED_REMOVAL_PREFIX,
  parseArchiveHookFailure
} from './archive-hook-removal-gate'
import { worktreeRemovalDiagnostic } from './removal'

const SHORT_OUTPUT_LINES = 3
const SHORT_ERROR_LENGTH = 600
const MAX_HIGHLIGHT_LENGTH = 300

// Orca appends this itself; the summary already names the exit code.
const EXIT_CODE_LINE = /^Command failed with exit code -?\d+\.$/

// `Error: …`, `fatal: …`, `error TS2304: …`, `npm ERR! …`, `[error] …`; not `error.rb:12`.
const ERROR_LABEL = /(?:^|[\s[(])(?:error|err|fatal|panic)(?: ?\[?[a-z]+\d+\]?)?[:!\]]/i
// `NoMethodError: …`, `… (NoMethodError)`, `java.lang.NullPointerException`, `… (Bundler::GemNotFound)`.
const EXCEPTION_NAME =
  /(?:^|[\s(.:])[A-Z]\w*(?:Error|Exception)(?:[:)]|$)|\([A-Z]\w*(?:::[A-Z]\w*)+\)$/
const FAILURE_PHRASE =
  /\b(?:could not|cannot|unable to|failed to|not found|no such file|permission denied)\b/i

export type ArchiveHookFailureSummary = {
  /** Null when the hook never reported an exit. */
  exitCode: number | null
  highlights: string[]
  /** Which nested worktree failed and which branches were kept; also part of the details. */
  context: string | null
  details: string
}

/** The first line that names an error (else the first that reads like a failure), then the last line. */
function pickHighlights(lines: readonly string[]): string[] {
  const cause =
    lines.find((line) => ERROR_LABEL.test(line) || EXCEPTION_NAME.test(line)) ??
    lines.find((line) => FAILURE_PHRASE.test(line))
  const picked = [cause, lines.at(-1)]
    .filter((line) => line !== undefined)
    .map((line) =>
      line.length > MAX_HIGHLIGHT_LENGTH ? `${line.slice(0, MAX_HIGHLIGHT_LENGTH)}…` : line
    )
  return [...new Set(picked)]
}

/** Null when the error is not an archive refusal or is short enough to show whole. */
export function summarizeArchiveHookFailure(error: string): ArchiveHookFailureSummary | null {
  // Other refusals can quote a whole archive refusal, e.g. in a Git lock reason; they have their own message.
  const failure =
    worktreeRemovalDiagnostic(error) === ARCHIVE_HOOK_FAILED_REMOVAL_PREFIX
      ? parseArchiveHookFailure(error)
      : null
  if (!failure) {
    return null
  }
  const output = stripAnsiEscapeSequences(failure.output)
  const lines = output
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length <= SHORT_OUTPUT_LINES && error.length <= SHORT_ERROR_LENGTH) {
    return null
  }
  return {
    exitCode: failure.exitCode,
    highlights: pickHighlights(lines.filter((line) => !EXIT_CODE_LINE.test(line))),
    context: failure.context,
    details: [failure.refusal, output, failure.context].filter(Boolean).join('\n\n')
  }
}
