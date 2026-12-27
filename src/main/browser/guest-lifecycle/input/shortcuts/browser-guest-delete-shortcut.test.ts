import { expect, it, vi } from 'vitest'
import { forwardGuestShortcutInput } from './browser-guest-shortcut-dispatch'

it('sends the workspace delete once from a browser page and keeps its repeats from the page', () => {
  const send = vi.fn()
  const preventDefault = vi.fn()
  const mac = process.platform === 'darwin'
  const press = (isAutoRepeat: boolean): boolean =>
    forwardGuestShortcutInput(
      {
        browserTabId: 'page',
        resolveRenderer: () => ({ send }) as unknown as Electron.WebContents,
        forwardBrowserPageZoom: vi.fn()
      },
      { preventDefault } as unknown as Electron.Event,
      {
        key: 'Backspace',
        code: 'Backspace',
        shift: true,
        alt: false,
        meta: mac,
        control: !mac,
        isAutoRepeat
      }
    )
  expect(press(false)).toBe(true)
  expect(press(true)).toBe(true)
  expect(send.mock.calls).toEqual([['ui:deleteCurrentWorkspace']])
  expect(preventDefault).toHaveBeenCalledTimes(2)
})
