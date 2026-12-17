// @vitest-environment happy-dom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import type React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  NativeChatPaneFileDropSurface,
  useNativeChatPaneFileDropClaim
} from './NativeChatPaneFileDropSurface'

const composerDrop = {
  deliver: vi.fn(async (_paths: string[]) => {}),
  disabled: false
}

// Stands in for the composer, which publishes this claim to the pane around it.
function ClaimingComposer(): React.JSX.Element {
  useNativeChatPaneFileDropClaim({
    destinationKey: 'composer',
    focusScopeKey: 'composer',
    disabled: composerDrop.disabled,
    captureExternalDrop: () => composerDrop.deliver,
    onDragOverCapture: () => {},
    onDropCapture: () => {}
  })
  return <div data-testid="composer" />
}

function renderChatPane(): { unmount: () => void } {
  return render(
    <NativeChatPaneFileDropSurface className="">
      <ClaimingComposer />
    </NativeChatPaneFileDropSurface>
  )
}

function dispatchOsFileDrag(type: 'dragover' | 'drop', files: readonly File[]): void {
  const event = new Event(type, { bubbles: true, cancelable: true })
  const dataTransfer = { types: ['Files'], files, dropEffect: 'none', effectAllowed: 'all' }
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
  // Only a real OS gesture is trusted; the drop owner ignores synthetic drops.
  Object.defineProperty(event, 'isTrusted', { value: true })
  act(() => {
    screen.getByTestId('composer').dispatchEvent(event)
  })
}

describe('NativeChatPaneFileDropSurface window activation', () => {
  beforeEach(() => {
    composerDrop.deliver.mockClear()
    composerDrop.disabled = false
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('brings Orca to the front only for a drop the chat takes', async () => {
    const activateWindow = vi.fn()
    vi.stubGlobal('api', {
      fs: {
        getPathForFile: (file: File) =>
          file.name === 'virtual' ? '' : '/Users/me/Desktop/shot.png',
        prepareDroppedPaths: async ({ paths }: { paths: string[] }) => ({ paths, failures: [] })
      },
      ui: { activateWindow }
    })
    const image = new File(['png'], 'shot.png', { type: 'image/png' })

    composerDrop.disabled = true
    const { unmount } = renderChatPane()
    dispatchOsFileDrag('drop', [image])
    expect(activateWindow).not.toHaveBeenCalled()
    unmount()

    composerDrop.disabled = false
    renderChatPane()
    dispatchOsFileDrag('dragover', [image])
    expect(activateWindow).not.toHaveBeenCalled()
    dispatchOsFileDrag(
      'drop',
      Array.from({ length: 257 }, () => image)
    )
    dispatchOsFileDrag('drop', [new File([''], 'virtual')])
    expect(activateWindow).not.toHaveBeenCalled()

    dispatchOsFileDrag('drop', [image])
    expect(activateWindow).toHaveBeenCalledOnce()
    await waitFor(() =>
      expect(composerDrop.deliver).toHaveBeenCalledWith(
        ['/Users/me/Desktop/shot.png'],
        expect.anything()
      )
    )
  })
})
