import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveWindowShortcutAction } from '../../../../../../shared/keybindings/window-shortcut-policy'
import { resolveWindowShortcutDispatch } from '../../../../../../shared/keybindings/window-shortcut-dispatch'
import { repo, worktree } from '../../worktree-list/grouping/worktree-list-groups-test-fixtures'

const mocks = vi.hoisted(() => ({
  state: new Map<string, unknown>(),
  runWorktreeDeletesInParallel: vi.fn()
}))

vi.mock('@/store', () => ({ useAppStore: { getState: () => mocks.state.get('active') } }))
vi.mock('./workspace-delete-lineage', () => ({
  getWorkspaceDeleteLineage: () => ({ descendants: [], deleteAllTargets: [] })
}))
vi.mock('@/lib/editor/unsaved-files/removal-unsaved-editor-files', () => ({
  collectRemovalUnsavedFiles: () => []
}))
vi.mock('./worktree-delete-execution', () => ({
  runWorktreeDeletesInParallel: mocks.runWorktreeDeletesInParallel
}))

// Loaded up front: the shortcut's own lazy import can outlast waitFor on a cold cache.
import './delete-worktree-flow'
import { deleteActiveWorkspaceFromShortcut } from './active-workspace-delete'
import { leaveStartPage, openStartPage } from '@/store/slices/ui/start-page-state'
import type { AppState } from '@/store/types'

type ShortcutTestState = Parameters<typeof deleteActiveWorkspaceFromShortcut>[0] &
  Pick<
    AppState,
    'clearWorktreeDeleteState' | 'openModal' | 'sshTargetLabels' | 'worktreeLineageById'
  > & {
    settings: Pick<NonNullable<AppState['settings']>, 'skipDeleteWorktreeConfirm'>
  }

const active = { ...worktree, id: 'active', instanceId: 'inc-active' }
const selected = { ...worktree, id: 'selected', instanceId: 'inc-selected' }
const openModal = vi.fn()
let state: ShortcutTestState

beforeEach(() => {
  openModal.mockReset()
  mocks.runWorktreeDeletesInParallel.mockReset()
  state = {
    activeModal: 'none',
    activeView: 'terminal',
    activeWorktreeId: active.id,
    activeWorkspaceExecutionHostId: null,
    activePendingCreationId: null,
    pendingWorktreeCreations: {},
    startPages: [],
    repos: [repo],
    worktreesByRepo: { [repo.id]: [selected, active] },
    worktreeLineageById: {},
    deleteStateByWorktreeId: {},
    sshTargetLabels: new Map(),
    settings: { skipDeleteWorktreeConfirm: true },
    clearWorktreeDeleteState: vi.fn(),
    openModal
  }
  mocks.state.set('active', state)
})

describe('workspace delete shortcut', () => {
  it.each([
    ['darwin', { meta: true, control: false }],
    ['linux', { meta: false, control: true }]
  ] as const)('claims Mod+Shift+Backspace globally on %s, even in a terminal', (platform, mods) => {
    const input = { key: 'Backspace', code: 'Backspace', alt: false, shift: true, ...mods }
    const terminal = { context: 'terminal', terminalShortcutPolicy: 'terminal-first' } as const
    expect(resolveWindowShortcutAction(input, platform)).toEqual({
      type: 'deleteCurrentWorkspace'
    })
    expect(resolveWindowShortcutAction(input, platform, {}, terminal)).toEqual({
      type: 'deleteCurrentWorkspace'
    })
  })

  it('fires once per press and swallows the repeats of a held chord', () => {
    const dispatch = (isAutoRepeat: boolean) =>
      resolveWindowShortcutDispatch(
        { type: 'deleteCurrentWorkspace' },
        {
          input: { key: 'Backspace', code: 'Backspace' },
          isAutoRepeat,
          floatingTerminalInputFocused: false,
          floatingPanelFocused: false,
          voice: undefined
        }
      )
    expect(dispatch(false)).toBe('dispatch')
    expect(dispatch(true)).toBe('consume')
  })

  it('asks before deleting the active workspace when confirmation is on', async () => {
    state.settings = { skipDeleteWorktreeConfirm: false }
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(true)
    await vi.waitFor(() =>
      expect(openModal).toHaveBeenCalledWith(
        'delete-worktree',
        expect.objectContaining({ worktreeId: active.id })
      )
    )
    expect(mocks.runWorktreeDeletesInParallel).not.toHaveBeenCalled()
  })

  it('asks before deleting a multi-repo task folder even when confirmation is off', async () => {
    state.worktreesByRepo = { [repo.id]: [{ ...active, taskFolderRoot: '/tasks/one' }] }
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(true)
    await vi.waitFor(() =>
      expect(openModal).toHaveBeenCalledWith('delete-worktree', expect.anything())
    )
    expect(mocks.runWorktreeDeletesInParallel).not.toHaveBeenCalled()
  })

  it('deletes the active workspace right away when confirmation is off', async () => {
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(true)
    await vi.waitFor(() =>
      expect(mocks.runWorktreeDeletesInParallel).toHaveBeenCalledWith([
        expect.objectContaining({ id: active.id })
      ])
    )
    expect(openModal).not.toHaveBeenCalled()
  })

  it('deletes a workspace on a paired server, keeping the server that owns it', async () => {
    const onServer = {
      ...active,
      hostId: 'ssh:box' as const,
      runtimeOwnerEnvironmentId: 'server'
    }
    state.repos = [{ ...repo, connectionId: 'box', executionHostId: 'runtime:server' }]
    state.worktreesByRepo = { [repo.id]: [selected, onServer] }
    state.activeWorkspaceExecutionHostId = 'runtime:server'
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(true)
    await vi.waitFor(() =>
      expect(mocks.runWorktreeDeletesInParallel).toHaveBeenCalledWith([onServer])
    )
  })

  it('deletes nothing while the start page covers the active workspace', async () => {
    state.startPages = openStartPage(
      [],
      {},
      {
        activeView: 'terminal',
        activeWorktreeId: active.id,
        activeGroupIdByWorktree: {},
        pendingWorktreeCreations: {}
      }
    )
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(false)
    expect(openModal).not.toHaveBeenCalled()
    expect(mocks.runWorktreeDeletesInParallel).not.toHaveBeenCalled()

    // Left, the same chord deletes, so the page was what held it back.
    state.startPages = leaveStartPage(state.startPages)
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(true)
    await vi.waitFor(() => expect(mocks.runWorktreeDeletesInParallel).toHaveBeenCalledTimes(1))
  })

  it('does nothing for the main worktree or while a modal is open', () => {
    state.worktreesByRepo = { [repo.id]: [{ ...active, isMainWorktree: true }] }
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(false)
    state.worktreesByRepo = { [repo.id]: [active] }
    state.activeModal = 'delete-worktree'
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(false)
    expect(openModal).not.toHaveBeenCalled()
  })

  it('never deletes a folder workspace', () => {
    state.activeWorktreeId = 'folder:notes'
    state.worktreesByRepo = { [repo.id]: [{ ...active, id: 'folder:notes' }] }
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(false)
    state.activeWorktreeId = active.id
    state.worktreesByRepo = { [repo.id]: [active] }
    state.repos = [{ ...repo, kind: 'folder' }]
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(false)
    // A paired server's folder project, next to a Git project with the same id on this computer.
    state.activeWorkspaceExecutionHostId = 'runtime:server'
    state.worktreesByRepo = {
      [repo.id]: [{ ...active, hostId: 'ssh:box', runtimeOwnerEnvironmentId: 'server' }]
    }
    state.repos = [
      repo,
      { ...repo, kind: 'folder', connectionId: 'box', executionHostId: 'runtime:server' }
    ]
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(false)
    expect(openModal).not.toHaveBeenCalled()
    expect(mocks.runWorktreeDeletesInParallel).not.toHaveBeenCalled()
  })

  it('ignores a folder project with the same id on another host', async () => {
    const local = { ...active, hostId: 'local' as const }
    state.worktreesByRepo = { [repo.id]: [local] }
    state.repos = [
      { ...repo, executionHostId: 'local' },
      { ...repo, kind: 'folder', executionHostId: 'ssh:box' }
    ]
    expect(deleteActiveWorkspaceFromShortcut(state)).toBe(true)
    await vi.waitFor(() =>
      expect(mocks.runWorktreeDeletesInParallel).toHaveBeenCalledWith([
        expect.objectContaining({ id: active.id })
      ])
    )
  })
})
