import { vi } from 'vitest'

type EventListener = (...args: unknown[]) => void
// Named here: the exported mocks' inferred type may not refer to Vitest's internal default.
type MockedFunction = (...args: unknown[]) => unknown

export function createUpdaterMocks() {
  const appListeners = new Map<string, EventListener[]>()
  const updaterListeners = new Map<string, EventListener[]>()
  const powerMonitorOnMock = vi.fn<(event: string, listener: () => void) => void>()
  const fetchNudgeMock = vi.fn<MockedFunction>().mockResolvedValue(null)
  const fetchNewerReleaseTagsMock = vi.fn<MockedFunction>()
  const fetchLatestStableReleaseTagMock = vi.fn<MockedFunction>()
  const fetchReleaseHistoryMock = vi.fn<MockedFunction>().mockResolvedValue(null)
  const getLinuxPackageTypeMock = vi.fn(() => 'non-root' as const)

  const appMock = {
    isPackaged: true,
    getVersion: vi.fn<MockedFunction>().mockReturnValue('1.0.60'),
    on: vi.fn((event: string, listener: EventListener) => {
      appListeners.set(event, [...(appListeners.get(event) ?? []), listener])
    }),
    prependListener: vi.fn((event: string, listener: EventListener) => {
      appListeners.set(event, [listener, ...(appListeners.get(event) ?? [])])
    }),
    emit: (event: string, ...args: unknown[]) => {
      for (const listener of appListeners.get(event) ?? []) {
        listener(...args)
      }
    }
  }

  const autoUpdaterMock = {
    autoDownload: false,
    autoInstallOnAppQuit: true,
    autoRunAppAfterInstall: true,
    allowDowngrade: false,
    disableDifferentialDownload: false,
    allowPrerelease: false,
    logger: undefined,
    on: vi.fn((event: string, listener: EventListener) => {
      updaterListeners.set(event, [...(updaterListeners.get(event) ?? []), listener])
      return autoUpdaterMock
    }),
    emit: (event: string, ...args: unknown[]) => {
      for (const listener of updaterListeners.get(event) ?? []) {
        listener(...args)
      }
    },
    setFeedURL: vi.fn<MockedFunction>(),
    checkForUpdates: vi.fn<MockedFunction>().mockResolvedValue(undefined),
    downloadUpdate: vi.fn<MockedFunction>().mockResolvedValue(undefined),
    quitAndInstall: vi.fn<MockedFunction>()
  }

  const resetUpdaterMocks = (): void => {
    appListeners.clear()
    updaterListeners.clear()
    appMock.isPackaged = true
    appMock.getVersion.mockReset().mockReturnValue('1.0.60')
    appMock.on.mockClear()
    appMock.prependListener.mockClear()
    autoUpdaterMock.autoInstallOnAppQuit = true
    autoUpdaterMock.autoRunAppAfterInstall = true
    autoUpdaterMock.autoDownload = false
    autoUpdaterMock.allowDowngrade = false
    autoUpdaterMock.disableDifferentialDownload = false
    autoUpdaterMock.allowPrerelease = false
    autoUpdaterMock.on.mockClear()
    autoUpdaterMock.setFeedURL.mockReset()
    autoUpdaterMock.checkForUpdates.mockReset().mockResolvedValue(undefined)
    autoUpdaterMock.downloadUpdate.mockReset().mockResolvedValue(undefined)
    autoUpdaterMock.quitAndInstall.mockReset()
    powerMonitorOnMock.mockReset()
    fetchNudgeMock.mockReset().mockResolvedValue(null)
    fetchNewerReleaseTagsMock.mockReset()
    fetchLatestStableReleaseTagMock.mockReset()
    fetchReleaseHistoryMock.mockReset().mockResolvedValue(null)
    getLinuxPackageTypeMock.mockReset().mockReturnValue('non-root')
  }

  const moduleFactories = {
    electron: () => ({
      app: appMock,
      autoUpdater: autoUpdaterMock,
      net: { fetch: vi.fn<MockedFunction>() },
      powerMonitor: { on: powerMonitorOnMock },
      shell: { showItemInFolder: vi.fn<MockedFunction>() },
      ipcMain: {
        on: vi.fn<MockedFunction>(),
        handle: vi.fn<MockedFunction>(),
        removeHandler: vi.fn<MockedFunction>()
      }
    }),
    electronUpdater: () => ({ autoUpdater: autoUpdaterMock }),
    electronUpdaterLoader: () => ({ loadElectronAutoUpdater: () => autoUpdaterMock }),
    ptyKillAll: () => ({ killAllPty: vi.fn<MockedFunction>() }),
    linuxUpdatePackageType: () => ({
      getLinuxPackageType: getLinuxPackageTypeMock,
      getLinuxRootPackageType: vi.fn<MockedFunction>().mockReturnValue('deb'),
      isExternallyManagedLinuxInstall: vi.fn<MockedFunction>().mockResolvedValue(false)
    }),
    updaterLifecycleDiagnostics: () => ({ recordUpdaterLifecycle: vi.fn<MockedFunction>() }),
    updaterChangelog: () => ({ fetchChangelog: vi.fn<MockedFunction>().mockResolvedValue(null) }),
    updaterNudge: () => ({
      fetchNudge: fetchNudgeMock,
      shouldApplyNudge: vi.fn<MockedFunction>().mockReturnValue(true)
    }),
    macosShipItScheduling: () => ({ configureMacShipItScheduling: vi.fn<MockedFunction>() }),
    updateInstallExitWatchdog: () => ({
      armUpdateInstallExitWatchdog: vi.fn<MockedFunction>(),
      disarmUpdateInstallExitWatchdog: vi.fn<MockedFunction>()
    }),
    updaterLatestStableRelease: () => ({
      fetchLatestStableReleaseTag: fetchLatestStableReleaseTagMock
    }),
    updaterReleaseHistory: () => ({ fetchReleaseHistory: fetchReleaseHistoryMock }),
    updaterPrereleaseFeed: () => ({
      fetchNewerReleaseTagsWithReadiness: fetchNewerReleaseTagsMock
    }),
    localBuildSwitch: () => ({ chooseLocalBuild: vi.fn<MockedFunction>().mockResolvedValue(null) }),
    localBuildFeedServer: () => ({ startLocalBuildFeed: vi.fn<MockedFunction>() })
  }

  return {
    appMock,
    autoUpdaterMock,
    fetchNudgeMock,
    fetchNewerReleaseTagsMock,
    fetchLatestStableReleaseTagMock,
    fetchReleaseHistoryMock,
    getLinuxPackageTypeMock,
    moduleFactories,
    powerMonitorOnMock,
    resetUpdaterMocks
  }
}
