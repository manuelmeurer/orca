import { useEffect, useLayoutEffect, useRef } from 'react'
import { useAppStore } from '@/store/index'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { isEditableTarget } from '@/lib/text-input/focus/editable-target'
import { keybindingMatchesAction } from '../../../../../../shared/keybindings/matching'
import {
  ModifierDoubleTapDetector,
  toModifierDoubleTapEvent
} from '../../../../../../shared/keybindings/modifier-double-tap-detector'
import type { Worktree } from '../../../../../../shared/worktree/types'

function isImeCompositionEvent(event: KeyboardEvent): boolean {
  return isImeOwnedKeyboardEvent(event) || event.key === 'Process' || event.key === 'Dead'
}

let openMenuDelete: (() => void) | null = null

/** Main intercepts the chord globally; an open workspace menu claims it for its own row, deletable or not. */
export function claimWorktreeContextMenuDeleteShortcut(): boolean {
  if (!openMenuDelete) {
    return false
  }
  openMenuDelete()
  return true
}

export function shouldShowWorktreeContextMenuDeleteShortcut(args: {
  isMultiContext: boolean
  worktree: Pick<Worktree, 'isMainWorktree'>
  batchDeleteCount: number
}): boolean {
  return args.isMultiContext ? args.batchDeleteCount > 0 : !args.worktree.isMainWorktree
}

export function useWorktreeContextMenuDeleteShortcut(args: {
  menuOpen: boolean
  canDelete: boolean
  onDelete: () => void
}): void {
  const { menuOpen, canDelete, onDelete } = args
  const onDeleteRef = useRef(onDelete)
  useLayoutEffect(() => {
    onDeleteRef.current = onDelete
  })

  useEffect(() => {
    if (!menuOpen) {
      return
    }
    let dispatched = false
    const dispatchDelete = (): void => {
      if (!canDelete || dispatched) {
        return
      }
      dispatched = true
      onDeleteRef.current()
    }
    openMenuDelete = dispatchDelete
    const detector = new ModifierDoubleTapDetector()
    const reset = (): void => detector.reset()
    const processDoubleTap = (event: KeyboardEvent, type: 'keyDown' | 'keyUp') =>
      detector.process(
        toModifierDoubleTapEvent({
          type,
          code: event.code,
          key: event.key,
          shift: event.shiftKey,
          control: event.ctrlKey,
          alt: event.altKey,
          meta: event.metaKey,
          isAutoRepeat: event.repeat
        }),
        Date.now()
      )

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (isImeCompositionEvent(event)) {
        reset()
        return
      }
      if (event.defaultPrevented || useAppStore.getState().activeModal !== 'none') {
        return
      }
      if (
        (event.target instanceof Element &&
          event.target.closest('[data-shortcut-recorder-active]') !== null) ||
        isEditableTarget(event.target)
      ) {
        reset()
        return
      }
      const detected = processDoubleTap(event, 'keyDown')
      if (
        !keybindingMatchesAction(
          'workspace.delete',
          detected ? { doubleTapModifier: detected.modifier } : event,
          getShortcutPlatform(),
          useAppStore.getState().keybindings
        )
      ) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      if (!event.repeat) {
        dispatchDelete()
      }
    }

    const handleKeyUp = (event: KeyboardEvent): void => {
      if (isImeCompositionEvent(event)) {
        reset()
        return
      }
      processDoubleTap(event, 'keyUp')
    }

    addAppKeyListener('keydown', handleKeyDown, { first: true })
    addAppKeyListener('keyup', handleKeyUp, { first: true })
    window.addEventListener('blur', reset)
    return () => {
      if (openMenuDelete === dispatchDelete) {
        openMenuDelete = null
      }
      removeAppKeyListener('keydown', handleKeyDown)
      removeAppKeyListener('keyup', handleKeyUp)
      window.removeEventListener('blur', reset)
      reset()
    }
  }, [menuOpen, canDelete])
}
