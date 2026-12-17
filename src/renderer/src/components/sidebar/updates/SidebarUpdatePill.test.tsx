import { expect, it } from 'vitest'
import { CUSTOM_UPDATE_INSTRUCTIONS } from '#shared/custom-update-policy'
import type { UpdateStatus } from '#shared/updater/update-status-types'
import { getKnownNewerUpdate } from '../sidebar-feedback/feedback-update-prompt'
import { deriveSidebarUpdatePillView } from './sidebar-update-pill-model'

const OFFER: UpdateStatus = { state: 'available', version: '1.5.0', changelog: null }

function pillView(updateStatus: UpdateStatus, dismissedUpdateVersion: string | null = null) {
  return deriveSidebarUpdatePillView(
    {
      updateStatus,
      dismissedUpdateVersion,
      updateUserInitiatedCycle: false,
      updateSettingsRun: null,
      updateCardCollapsed: false
    },
    { isWeb: false }
  )
}

it('offers no update or restart action on a custom build', () => {
  const custom = { ...OFFER, manualUpdateInstructions: CUSTOM_UPDATE_INSTRUCTIONS }
  // The update card shows an open offer, so the pill stays away; a dismissed one stays dismissed.
  expect(pillView(custom)).toBeNull()
  expect(pillView(custom, '1.5.0')).toBeNull()
  // A required offer reaches the pill once its card is dismissed.
  const required = { requiredByTeam: true } as const
  expect(pillView({ ...custom, ...required }, '1.5.0')).toMatchObject({
    label: 'Orca update',
    action: null
  })
  expect(getKnownNewerUpdate(custom)).toBeNull()

  // An upstream build keeps its action and the feedback dialog's update prompt.
  expect(pillView({ ...OFFER, ...required }, '1.5.0')).toMatchObject({
    action: { kind: 'update' }
  })
  expect(getKnownNewerUpdate(OFFER)).toBe(OFFER)
})
