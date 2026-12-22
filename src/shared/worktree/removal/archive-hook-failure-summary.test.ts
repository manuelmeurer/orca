import { describe, expect, it } from 'vitest'
import { summarizeArchiveHookFailure } from './archive-hook-failure-summary'
import { formatArchiveHookFailure } from './archive-hook-removal-gate'
import { createLockedWorktreeRemovalError } from './removal'

function archiveError(output: string, exitCode?: number): string {
  return formatArchiveHookFailure({
    worktreePath: '/repos/app/wt-1',
    outcome: exitCode === undefined ? 'unverifiable' : 'exited',
    ...(exitCode === undefined ? {} : { exitCode }),
    output
  })
}

const BUNDLER_CRASH = [
  '--- ERROR REPORT TEMPLATE -------------------------------------------------------',
  '',
  '```',
  "NoMethodError: undefined method 'fetch' for nil",
  "  /opt/ruby/lib/bundler/error.rb:12:in 'Bundler::Settings#load'",
  "  /opt/ruby/lib/bundler/friendly_errors.rb:118:in 'Bundler.with_friendly_errors'",
  '```',
  '',
  '## Environment',
  '',
  'Bundler   4.0.3',
  '--- TEMPLATE END ----------------------------------------------------------------',
  '',
  'Unfortunately, an unexpected error occurred, and Bundler cannot continue.',
  '',
  'bash: line 1: /bin/teardown: No such file or directory',
  'Command failed with exit code 127.'
].join('\n')

describe('summarizeArchiveHookFailure', () => {
  it('names the first error and the last line of a long output and keeps everything in the details', () => {
    const summary = summarizeArchiveHookFailure(archiveError(BUNDLER_CRASH, 127))
    expect(summary?.exitCode).toBe(127)
    expect(summary?.highlights).toEqual([
      "NoMethodError: undefined method 'fetch' for nil",
      'bash: line 1: /bin/teardown: No such file or directory'
    ])
    expect(summary?.details).toContain('/repos/app/wt-1 — exited 127.')
    expect(summary?.details.endsWith(BUNDLER_CRASH)).toBe(true)
  })

  it.each([
    [
      "/app/a.rb:3:in 'x': Could not find rake (Bundler::GemNotFound)",
      "/app/a.rb:3:in 'x': Could not find rake (Bundler::GemNotFound)"
    ],
    ['\u001b[31mfatal:\u001b[0m not a git repository', 'fatal: not a git repository'],
    [
      'src/a.ts(1,2): error TS2304: Cannot find name',
      'src/a.ts(1,2): error TS2304: Cannot find name'
    ]
  ])('prefers a named error over an earlier failure phrase: %j', (line, highlight) => {
    const summary = summarizeArchiveHookFailure(
      archiveError(`cache not found, skipping\n0 errors so far\n${line}\n  at step 2\ndone`, 1)
    )
    expect(summary?.highlights).toEqual([highlight, 'done'])
  })

  it('falls back to a failure phrase, then to the last line alone', () => {
    expect(
      summarizeArchiveHookFailure(archiveError('a\nCould not find rake-13\nb\nc', 7))?.highlights
    ).toEqual(['Could not find rake-13', 'c'])
    expect(summarizeArchiveHookFailure(archiveError('a\nb\nc\nd', 7))?.highlights).toEqual(['d'])
  })

  it('reports no exit code for a hook that never exited', () => {
    const summary = summarizeArchiveHookFailure(
      archiveError('a\nb\nc\nHook timed out after 120000ms.')
    )
    expect(summary?.exitCode).toBeNull()
    expect(summary?.highlights).toEqual(['Hook timed out after 120000ms.'])
  })

  it('leaves short archive failures and other errors alone', () => {
    expect(
      summarizeArchiveHookFailure(archiveError('boom\nCommand failed with exit code 1.', 1))
    ).toBeNull()
    expect(summarizeArchiveHookFailure('error: x\n'.repeat(50))).toBeNull()
  })
  it('leaves a Git lock refusal alone when its reason quotes an archive failure', () => {
    const quoted = archiveError(BUNDLER_CRASH, 127)
    const lock = createLockedWorktreeRemovalError(quoted).message
    expect(summarizeArchiveHookFailure(lock)).toBeNull()
    expect(
      summarizeArchiveHookFailure(`Could not delete nested worktree /repos/app/wt-1: ${lock}`)
    ).toBeNull()
    // The failure toast passes its own lock copy, which quotes the reason too.
    expect(
      summarizeArchiveHookFailure(`This workspace is locked by Git. Git reported: ${quoted}.`)
    ).toBeNull()
  })

  it('summarizes an archive failure whose output quotes a Git lock', () => {
    const output = `fatal: cannot remove a locked working tree\n${BUNDLER_CRASH}`
    expect(summarizeArchiveHookFailure(archiveError(output, 128))?.highlights[0]).toBe(
      'fatal: cannot remove a locked working tree'
    )
  })

  it('reads the older nested wording, which names the nested worktree first', () => {
    const summary = summarizeArchiveHookFailure(
      `Could not delete nested worktree /repos/app/wt-1: ${archiveError(BUNDLER_CRASH, 127)} Branches kept after earlier deletions: a.`
    )
    expect(summary?.highlights.at(-1)).toBe(
      'bash: line 1: /bin/teardown: No such file or directory'
    )
    expect(summary?.context).toBe('Branches kept after earlier deletions: a.')
    expect(summary?.details).toMatch(/^Could not delete nested worktree \/repos\/app\/wt-1: /)
  })
})
