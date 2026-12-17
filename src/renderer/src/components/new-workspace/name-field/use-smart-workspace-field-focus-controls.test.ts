// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { useSmartWorkspaceFieldFocusControls } from './use-smart-workspace-field-focus-controls'

function focusFeedbackAfterTab(opensFocused: boolean): string {
  const { result } = renderHook(() =>
    useSmartWorkspaceFieldFocusControls({
      props: { selectedSource: null, disabled: false, opensFocused },
      state: { mode: 'smart' }
    })
  )
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    result.current.nameInputFocusRing.onFocus()
  })
  return result.current.nameInputFocusRing.focusFeedback
}

it('draws the full ring on the first Tab into the name input when the project picker opened focused', () => {
  expect(focusFeedbackAfterTab(false)).toBe('default')
})

it('keeps the quiet opening border when a locked project leaves the opening focus on the name input', () => {
  expect(focusFeedbackAfterTab(true)).toBe('border')
})
