// @vitest-environment happy-dom
// Hosts before 1.4.324 name the nested worktree before the refusal, so it doesn't start the message.
import type React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { formatArchiveHookFailure } from '../../../../../../shared/worktree/removal/archive-hook-removal-gate'
import {
  classifyWorktreeRemovalFailure,
  createLockedWorktreeRemovalError,
  getLockedWorktreeRemovalReason
} from '../../../../../../shared/worktree/removal/removal'
import { showDeleteWorktreeFailureToast } from './delete-worktree-failure-toast'

const sonner = vi.hoisted(() => {
  const shown: { description?: React.ReactNode } = {}
  const show = (_title: string, options: { description?: React.ReactNode }): void => {
    shown.description = options.description
  }
  return { shown, show }
})
vi.mock('sonner', () => ({
  toast: { error: sonner.show, info: sonner.show, dismiss: vi.fn(), getToasts: () => [] }
}))

afterEach(cleanup)

const LEAD = 'Could not delete nested worktree /w/parent/child: '
const GIT_LOCK = 'fatal: cannot remove a locked working tree'

function archiveFailure(output: string): string {
  return formatArchiveHookFailure({
    worktreePath: '/w/parent/child',
    outcome: 'exited',
    exitCode: 128,
    output
  })
}

function showToast(error: string): void {
  const verdict = classifyWorktreeRemovalFailure(
    error,
    { force: false, allowUnverifiedPtyStop: false },
    null
  )
  showDeleteWorktreeFailureToast({
    error,
    canForceDelete: false,
    forceDeleteReason: verdict.forceDeleteReason,
    lockReason: getLockedWorktreeRemovalReason(error),
    canWaiveArchiveHook: verdict.canWaiveArchiveHook,
    onViewChanges: () => {},
    onForceDelete: () => {},
    onDeleteAnyway: () => {},
    worktreeId: 'repo::/w/parent',
    worktreeName: 'parent'
  })
  render(<TooltipProvider>{sonner.shown.description}</TooltipProvider>)
}

it.each([
  ['short', GIT_LOCK, /Archive hook failed for worktree: \/w\/parent\/child/],
  ['long', `${GIT_LOCK}\na\nb\nc`, /The archive script failed \(exit 128\)/]
])('shows a %s nested archive failure whose output quotes a Git lock', (_name, output, text) => {
  showToast(`${LEAD}${archiveFailure(output)}`)
  expect(screen.getByText(text)).toBeTruthy()
  expect(screen.queryByText(/This workspace is locked by Git/)).toBeNull()
  expect(screen.getByRole('button', { name: 'View' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Delete Anyway' })).toBeTruthy()
})

it.each([
  ['nested', LEAD],
  ['direct', '']
])('keeps the lock message for a %s lock whose reason quotes an archive failure', (_name, lead) => {
  showToast(`${lead}${createLockedWorktreeRemovalError(archiveFailure('a\nb\nc\nd')).message}`)
  expect(screen.getByText(/This workspace is locked by Git/)).toBeTruthy()
  expect(screen.queryByText(/The archive script failed/)).toBeNull()
  expect(screen.queryByRole('button', { name: 'View' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Delete Anyway' })).toBeNull()
})

it("keeps the lock message for a nested refusal in Git's own words", () => {
  showToast(`${LEAD}${GIT_LOCK}, use 'remove -f -f' to override`)
  expect(screen.getByText(/This workspace is locked by Git/)).toBeTruthy()
})
