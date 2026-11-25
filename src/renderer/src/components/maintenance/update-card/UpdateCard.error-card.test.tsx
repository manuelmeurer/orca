// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, type RenderResult } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UpdateStatus } from '../../../../../shared/updater/update-status-types'
import { CUSTOM_UPDATE_INSTRUCTIONS } from '../../../../../shared/custom-update-policy'
import { useAppStore } from '../../../store/index'
import { UpdateCard } from './UpdateCard'
import { NotificationCardStack } from '../../notifications/NotificationCardStack'

const openUrl = vi.fn()
const download = vi.fn()
const check = vi.fn()
const quitAndInstall = vi.fn()
const getInstructions = vi.fn()
const showLinuxPackage = vi.fn()
const writeClipboardText = vi.fn()
const relaunch = vi.fn()
const setSettings = vi.fn()

function renderWithInitialStatus(updateStatus: UpdateStatus): RenderResult {
  useAppStore.setState({
    updateStatus,
    updateChangelog: null,
    dismissedUpdateVersion: null,
    updateCardCollapsed: false,
    updateReassuranceSeen: true
  })
  return render(
    <NotificationCardStack>
      <UpdateCard />
    </NotificationCardStack>
  )
}

function renderAfterAvailableStatus(): RenderResult {
  return renderWithInitialStatus({ state: 'available', version: '1.4.200', changelog: null })
}

function mockReducedMotion(matches: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockReturnValue({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    })
  })
}

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  openUrl.mockReset().mockResolvedValue(undefined)
  download.mockReset().mockResolvedValue(undefined)
  check.mockReset().mockResolvedValue(undefined)
  quitAndInstall.mockReset().mockResolvedValue({ accepted: true })
  showLinuxPackage.mockReset().mockResolvedValue(undefined)
  writeClipboardText.mockReset().mockResolvedValue(undefined)
  relaunch.mockReset().mockResolvedValue(undefined)
  setSettings.mockReset().mockResolvedValue(undefined)
  getInstructions.mockReset().mockResolvedValue({
    ok: true,
    command: 'sudo apt-get install -y /tmp/orca_1.4.200_amd64.deb',
    packageFileName: 'orca_1.4.200_amd64.deb'
  })
  Object.defineProperty(window, 'api', {
    configurable: true,
    value: {
      app: { relaunch },
      settings: { set: setSettings },
      shell: { openUrl },
      ui: { set: vi.fn().mockResolvedValue(undefined), writeClipboardText },
      updater: {
        check,
        dismissNudge: vi.fn(),
        dismissAvailableUpdate: vi.fn().mockResolvedValue(undefined),
        download,
        getLinuxPackageInstallInstructions: getInstructions,
        showLinuxPackage,
        quitAndInstall
      }
    }
  })
  mockReducedMotion(false)
})

afterEach(() => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

async function flushActions(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 8; i += 1) {
      await Promise.resolve()
    }
  })
}

describe('UpdateCard Linux package-install recovery', () => {
  it('links unusable package metadata to the release without offering a futile retry', () => {
    const message =
      'The downloaded package metadata could not be verified. Quit Orca before downloading and installing the update from the official release page.'
    renderWithInitialStatus({
      state: 'error',
      message,
      version: '1.4.200',
      retryable: false
    })

    expect(screen.getByText('Update Error')).toBeTruthy()
    expect(screen.getByText(message)).toBeTruthy()
    expect(screen.queryByText('Install update manually')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retry Download' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Download Manually' }))
    expect(openUrl).toHaveBeenCalledWith('https://github.com/stablyai/orca/releases/tag/v1.4.200')
  })

  it('relaunches once when Enable & Restart is double-clicked', async () => {
    renderAfterAvailableStatus()

    act(() =>
      useAppStore
        .getState()
        .setUpdateStatus({ state: 'error', message: 'net::ERR_HTTP2_PROTOCOL_ERROR' })
    )

    // aria-disabled still dispatches clicks; the handler guard must prevent duplicate relaunch.
    const enable = screen.getByRole('button', { name: 'Enable & Restart' })
    fireEvent.click(enable)

    const pending = screen.getByRole('button', { name: 'Restarting...' })
    expect(pending.getAttribute('aria-disabled')).toBe('true')
    let secondClickDispatched = false
    pending.addEventListener('click', () => {
      secondClickDispatched = true
    })
    fireEvent.click(pending)
    await flushActions()

    expect(secondClickDispatched).toBe(true)

    expect(setSettings).toHaveBeenCalledTimes(1)
    expect(setSettings).toHaveBeenCalledWith({ electronHttp1CompatibilityMode: true })
    expect(relaunch).toHaveBeenCalledTimes(1)
  })
})

it('offers only manual instructions for a custom build update', () => {
  renderWithInitialStatus({
    state: 'available',
    version: '1.4.208',
    changelog: null,
    manualUpdateInstructions: CUSTOM_UPDATE_INSTRUCTIONS
  })
  expect(screen.queryByRole('button', { name: 'Update' })).toBeNull()
  expect(screen.getByText(CUSTOM_UPDATE_INSTRUCTIONS)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Release notes' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Dismiss update' })).toBeTruthy()
})

it('pages through release notes above the install line for a custom build update', () => {
  renderWithInitialStatus({
    state: 'available',
    version: '1.4.264',
    changelog: null,
    manualUpdateInstructions: CUSTOM_UPDATE_INSTRUCTIONS,
    releaseHistory: {
      installedVersion: '1.4.263+custom.1',
      newerReleaseCount: 1,
      releases: [
        {
          version: '1.4.264',
          publishedAt: '2026-11-20T10:00:00Z',
          notes: 'Faster startup',
          releaseUrl: 'https://github.com/stablyai/orca/releases/tag/v1.4.264'
        }
      ]
    }
  })
  expect(screen.getByText(/v1\.4\.263\+custom\.1 · 1 new release/)).toBeTruthy()
  expect(screen.getByText('Faster startup')).toBeTruthy()
  const pagerLink = screen.getByRole('button', { name: 'View on GitHub' })
  const instructions = screen.getByText(CUSTOM_UPDATE_INSTRUCTIONS)
  expect(
    pagerLink.compareDocumentPosition(instructions) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Update' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Release notes' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Dismiss update' })).toBeTruthy()
})

it('hides the rich update action for custom builds', () => {
  useAppStore.setState({
    updateStatus: {
      state: 'available',
      version: '1.4.208',
      changelog: null,
      manualUpdateInstructions: CUSTOM_UPDATE_INSTRUCTIONS
    },
    updateChangelog: {
      release: {
        title: 'New release',
        description: 'Release details',
        releaseNotesUrl: 'https://example.com/release'
      },
      releasesBehind: 1
    },
    dismissedUpdateVersion: null,
    updateCardCollapsed: false,
    updateReassuranceSeen: false
  })
  render(
    <NotificationCardStack>
      <UpdateCard />
    </NotificationCardStack>
  )
  expect(screen.getByText('New: New release')).toBeTruthy()
  expect(screen.getByText(CUSTOM_UPDATE_INSTRUCTIONS)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Update' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Release notes' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Dismiss update' })).toBeTruthy()
  expect(screen.queryByText(/Your terminal sessions won't be interrupted/)).toBeNull()
})

it('does not offer restart for a custom build with a downloaded status', () => {
  mockReducedMotion(true)
  renderWithInitialStatus({
    state: 'downloaded',
    version: '1.4.208',
    manualUpdateInstructions: CUSTOM_UPDATE_INSTRUCTIONS
  })
  expect(screen.getByText(CUSTOM_UPDATE_INSTRUCTIONS)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Restart|Install|^Update$/ })).toBeNull()
  expect(quitAndInstall).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss update' }))
  expect(screen.queryByRole('complementary', { name: 'Update ready to install' })).toBeNull()
})
