import { vi } from 'vitest'

/** For `beforeAll`: the updater's first load in a fresh checkout can outlast a single test's limit. */
export const COLD_LOAD_TIMEOUT_MS = 180_000

export async function loadUpdaterModule() {
  vi.resetModules()
  return import('../updater-service')
}
