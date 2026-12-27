// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useAppStore } from '@/store'
import { deleteCurrentWorkspaceFromShortcut } from '@/app-shell/app-commands/workspace-shortcut-ipc-bridge'
import type { Worktree } from '../../../../../../shared/worktree/types'
import * as deleteFlow from '../deletion/delete-worktree-flow'
import { open, primaryCheckout } from './WorktreeContextMenu.fixture'
import './WorktreeContextMenuPopup'

vi.mock('../deletion/delete-worktree-flow', async (importOriginal) => ({
  ...(await importOriginal<typeof deleteFlow>()),
  runWorktreeDelete: vi.fn()
}))

const initialState = useAppStore.getState()

beforeEach(() => {
  vi.mocked(deleteFlow.runWorktreeDelete).mockClear()
})

afterEach(() => {
  cleanup()
  useAppStore.setState(initialState, true)
})

async function pressDeleteWithMenuOpen(
  fixture: typeof open,
  isDeleting = false
): Promise<{ row: Worktree; active: Worktree }> {
  const row = Object.values(fixture.store?.worktreesByRepo ?? {}).flat()[0]
  const active = {
    ...row,
    id: 'orca::/preview/orca/active',
    instanceId: 'active-instance',
    path: '/preview/orca/active',
    isMainWorktree: false
  }
  useAppStore.setState({
    ...fixture.store,
    worktreesByRepo: { [row.repoId]: [row, active] },
    activeWorktreeId: active.id,
    activeView: 'terminal',
    activeModal: 'none',
    deleteStateByWorktreeId: isDeleting
      ? {
          [row.id]: {
            isDeleting: true,
            error: null,
            canForceDelete: false,
            forceDeleteReason: null
          }
        }
      : {}
  })
  render(<TooltipProvider>{fixture.render()}</TooltipProvider>)
  fireEvent.contextMenu(screen.getByText('Prepare the release'))
  await screen.findByRole('menu')
  await act(async () => {
    deleteCurrentWorkspaceFromShortcut()
    // The menu defers its delete by a task; both routes then load the delete flow.
    await new Promise((resolve) => setTimeout(resolve))
    await vi.dynamicImportSettled()
  })
  return { row, active }
}

it('deletes the row of the open workspace menu, not the active workspace', async () => {
  const { row } = await pressDeleteWithMenuOpen(open)
  expect(vi.mocked(deleteFlow.runWorktreeDelete).mock.calls.map(([id]) => id)).toEqual([row.id])
})

it.each([
  { name: 'a primary worktree', fixture: primaryCheckout, isDeleting: false },
  { name: 'a workspace already being deleted', fixture: open, isDeleting: true }
])('deletes nothing while the menu of $name is open', async ({ fixture, isDeleting }) => {
  const { active } = await pressDeleteWithMenuOpen(fixture, isDeleting)
  expect(deleteFlow.runWorktreeDelete).not.toHaveBeenCalled()

  // Closed, the same chord reaches the active workspace, so the open menu was what held it back.
  cleanup()
  deleteCurrentWorkspaceFromShortcut()
  await vi.waitFor(() =>
    expect(deleteFlow.runWorktreeDelete).toHaveBeenCalledWith(active.id, expect.anything())
  )
})
