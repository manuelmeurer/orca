// One owner for the message list: hover timers, keyboard opening, the hover latch and teardown.

import { useCallback, useLayoutEffect, useRef, useState } from 'react'

/** Feels immediate, yet a pointer that only passes over the ticks rarely opens the list. */
const NATIVE_CHAT_RAIL_LIST_OPEN_MS = 100
const NATIVE_CHAT_RAIL_LIST_CLOSE_MS = 150

/** `hover` never holds focus or keys; `focus` is a dialog the reader is typing in. */
export type NativeChatRailListMode = 'hover' | 'focus'

type NativeChatRailListOpen = {
  open: boolean
  mode: NativeChatRailListMode
  /** The tick focus returns to; it stays sampled and is the rail's tab stop while focus is inside. */
  openerId: string | null
  /** Bumped by every keyboard open, so an already-mounted panel still moves focus to its filter. */
  focusRequest: number
  /** The pointer came onto the ticks or moved over them. */
  railPointer: (event: React.PointerEvent) => void
  railPointerLeave: (event: React.PointerEvent) => void
  panelPointerEnter: () => void
  panelPointerLeave: (event: React.PointerEvent) => void
  openFromKeyboard: (openerId: string | null) => void
  /** Focus entered a hover-opened panel, as by clicking its filter. */
  promote: (openerId: string | null) => void
  /** Drop a pending hover open, as for a press on a tick. */
  cancelOpen: () => void
  close: () => void
  /** The opener's message left the rail. */
  dropOpener: () => void
}

export function useNativeChatRailListOpen({
  enabled
}: {
  enabled: boolean
}): NativeChatRailListOpen {
  const [state, setState] = useState<{
    open: boolean
    mode: NativeChatRailListMode
    openerId: string | null
    focusRequest: number
  }>({ open: false, mode: 'hover', openerId: null, focusRequest: 0 })
  const openTimer = useRef<number | null>(null)
  const closeTimer = useRef<number | null>(null)
  const onRail = useRef(false)
  /** After a press, pick, Escape or blur, hover stays off until the pointer leaves the ticks and returns. */
  const latched = useRef(false)
  // Teardown: hidden, cleared, subagent view, narrow or short. Focus is the pane's to hand off.
  const [wasEnabled, setWasEnabled] = useState(enabled)
  if (wasEnabled !== enabled) {
    setWasEnabled(enabled)
    if (!enabled) {
      setState((current) => ({ ...current, open: false, mode: 'hover', openerId: null }))
    }
  }
  const clearTimers = useCallback(() => {
    if (openTimer.current !== null) {
      window.clearTimeout(openTimer.current)
      openTimer.current = null
    }
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }, [])

  const cancelOpen = useCallback(() => {
    clearTimers()
    latched.current = onRail.current
  }, [clearTimers])

  const close = useCallback(() => {
    cancelOpen()
    setState((current) =>
      current.open || current.openerId !== null
        ? { ...current, open: false, mode: 'hover', openerId: null }
        : current
    )
  }, [cancelOpen])

  useLayoutEffect(() => {
    if (!enabled) {
      return
    }
    return () => {
      clearTimers()
      // A rail hidden under the pointer reports no leave.
      onRail.current = false
      latched.current = false
    }
  }, [clearTimers, enabled])

  const panelPointerEnter = useCallback(() => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }, [])

  const railPointer = useCallback(
    (event: React.PointerEvent) => {
      if (event.pointerType === 'touch') {
        return
      }
      onRail.current = true
      panelPointerEnter()
      // A held button is a drag crossing the rail, as when selecting text; moves after its release open.
      if (
        !enabled ||
        state.open ||
        latched.current ||
        event.buttons !== 0 ||
        openTimer.current !== null
      ) {
        return
      }
      openTimer.current = window.setTimeout(() => {
        openTimer.current = null
        setState((current) => (current.open ? current : { ...current, open: true, mode: 'hover' }))
      }, NATIVE_CHAT_RAIL_LIST_OPEN_MS)
    },
    [enabled, panelPointerEnter, state.open]
  )

  const panelPointerLeave = useCallback(
    (event: React.PointerEvent) => {
      // Focus mode belongs to the keyboard: only focus leaving closes it.
      if (event.pointerType === 'touch' || state.mode === 'focus' || closeTimer.current !== null) {
        return
      }
      closeTimer.current = window.setTimeout(() => {
        closeTimer.current = null
        setState((current) =>
          current.open && current.mode === 'hover'
            ? { ...current, open: false, openerId: null }
            : current
        )
      }, NATIVE_CHAT_RAIL_LIST_CLOSE_MS)
    },
    [state.mode]
  )

  const railPointerLeave = useCallback(
    (event: React.PointerEvent) => {
      if (event.pointerType === 'touch') {
        return
      }
      onRail.current = false
      latched.current = false
      if (openTimer.current !== null) {
        window.clearTimeout(openTimer.current)
        openTimer.current = null
      }
      if (state.open) {
        panelPointerLeave(event)
      }
    },
    [panelPointerLeave, state.open]
  )

  const openFromKeyboard = useCallback(
    (openerId: string | null) => {
      if (!enabled) {
        return
      }
      clearTimers()
      setState((current) => ({
        open: true,
        mode: 'focus',
        openerId,
        focusRequest: current.focusRequest + 1
      }))
    },
    [clearTimers, enabled]
  )

  const promote = useCallback(
    (openerId: string | null) => {
      clearTimers()
      setState((current) =>
        current.open && current.mode === 'hover' ? { ...current, mode: 'focus', openerId } : current
      )
    },
    [clearTimers]
  )

  const dropOpener = useCallback(() => {
    setState((current) => (current.openerId === null ? current : { ...current, openerId: null }))
  }, [])

  return {
    ...state,
    railPointer,
    railPointerLeave,
    panelPointerEnter,
    panelPointerLeave,
    openFromKeyboard,
    promote,
    cancelOpen,
    close,
    dropOpener
  }
}
