import { expect, it } from 'vitest'
import { CUSTOM_UPDATE_INSTRUCTIONS } from '../../../../../shared/custom-update-policy'
import type { UpdateStatus } from '../../../../../shared/updater/update-status-types'
import { getKnownNewerUpdate } from '../sidebar-feedback/feedback-update-prompt'
import { deriveSidebarUpdatePillView } from './sidebar-update-pill-model'

const OFFERS: UpdateStatus[] = [
  { state: 'available', version: '1.5.0', changelog: null },
  { state: 'downloaded', version: '1.5.0' }
]

function pillView(updateStatus: UpdateStatus, dismissedUpdateVersion: string | null = null) {
  return deriveSidebarUpdatePillView(
    {
      updateStatus,
      dismissedUpdateVersion,
      updateUserInitiatedCycle: false,
      updateSettingsRun: null
    },
    { isWeb: false }
  )
}

it('offers no update or restart action on a custom build', () => {
  for (const status of OFFERS) {
    const custom = { ...status, manualUpdateInstructions: CUSTOM_UPDATE_INSTRUCTIONS }
    expect(pillView(custom)).toMatchObject({
      label: 'Orca update',
      action: null,
      canDismiss: true
    })
    expect(pillView(custom, '1.5.0')).toBeNull()
    expect(getKnownNewerUpdate(custom)).toBeNull()

    // An upstream build keeps its action and the feedback dialog's update prompt.
    expect(pillView(status)?.action).not.toBeNull()
    expect(getKnownNewerUpdate(status)).toBe(status)
  }
})
