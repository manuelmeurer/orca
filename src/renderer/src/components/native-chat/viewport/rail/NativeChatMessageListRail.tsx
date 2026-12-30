// Stands in for the wheel in ./NativeChatMessageRail: hovering the ticks lists every message at once.

import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import {
  selectNativeChatRailTicks,
  type NativeChatRailItem
} from './native-chat-message-rail-items'
import { nativeChatRailItemLabel } from './native-chat-rail-item-label'
import { NativeChatRailMessagePanel } from './NativeChatRailMessagePanel'
import type { NativeChatMessageRailState } from './use-native-chat-message-rail'
import { railKeyStep } from './use-native-chat-rail-input'
import { useNativeChatRailListOpen } from './use-native-chat-rail-list-open'
import { useNativeChatTranscriptInteractive } from '../../conversation/projection/NativeChatContextClearFade'

/** Nominal line height for line-mode wheel deltas, which arrive as ~3 per notch. */
const WHEEL_LINE_PX = 16

/** The ticks overlay the pane, so the wheel over them reaches no scroller by itself. */
function scrollListFromRail(event: React.WheelEvent, panel: HTMLElement | null): void {
  const list = panel?.querySelector<HTMLElement>('[data-native-chat-rail-list]')
  if (!list || event.ctrlKey) {
    return
  }
  const scale =
    event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? WHEEL_LINE_PX
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? list.clientHeight
        : 1
  list.scrollTop += event.deltaY * scale
}

export const NativeChatMessageRail = memo(function NativeChatMessageRail({
  rail,
  onSelect,
  pendingId = null,
  listEnabled = true
}: {
  rail: NativeChatMessageRailState
  onSelect: (item: NativeChatRailItem) => void
  /** A tick whose older history is still paging in. */
  pendingId?: string | null
  /** The conversation's transcript is shown: the list may open. */
  listEnabled?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  useUiLanguageRevision()
  const { items, focusId } = rail
  const interactive = useNativeChatTranscriptInteractive()
  const enabled = rail.visible && listEnabled && interactive
  const railRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  /** A message an arrow key asked to focus, whose tick is not drawn until the next render. */
  const focusRequest = useRef<string | null>(null)
  const panelId = useId()
  const [jump, setJump] = useState<{ id: string } | null>(null)
  const list = useNativeChatRailListOpen({ enabled })
  const { openerId, dropOpener } = list
  const ticks = useMemo(
    () =>
      selectNativeChatRailTicks({
        items,
        keepIds: [rail.activeId, openerId, focusId, pendingId],
        maxTicks: rail.maxTicks
      }),
    [items, rail.activeId, openerId, focusId, pendingId, rail.maxTicks]
  )
  const positions = useMemo(() => new Map(items.map((item, index) => [item.id, index])), [items])

  useEffect(() => {
    if (openerId !== null && !positions.has(openerId)) {
      dropOpener()
    }
  }, [dropOpener, openerId, positions])

  const focusTick = (id: string | null): boolean => {
    const tick = Array.from(railRef.current?.querySelectorAll('button') ?? []).find(
      (button) => button.dataset.nativeChatRailTick === id
    )
    tick?.focus({ preventScroll: true })
    return tick !== undefined
  }

  useLayoutEffect(() => {
    // Good for one render only, so a late request can't pull focus back from the composer.
    const id = focusRequest.current
    focusRequest.current = null
    if (id !== null && id === focusId) {
      focusTick(id)
    }
  }, [focusId, ticks])

  if (!rail.visible) {
    return null
  }

  // One tab stop for the whole rail; while focus is in the list, Shift+Tab returns to its opener.
  const tabId =
    [openerId, focusId, rail.activeId].find((id) => ticks.some((item) => item.id === id)) ??
    ticks[0]?.id ??
    null

  // A click leaves the list as it is: open to browse on, or closed.
  const jumpTo = (item: NativeChatRailItem): void => {
    setJump({ id: item.id })
    onSelect(item)
  }

  const pick = (item: NativeChatRailItem): void => {
    // Restore focus while the opener is still pinned among the sampled ticks.
    if (openerId !== null) {
      focusTick(openerId)
    }
    list.close()
    onSelect(item)
  }

  return (
    <>
      <div
        ref={railRef}
        role="toolbar"
        data-native-chat-rail
        aria-label={t('components.native-chat.railLabel', 'Your messages')}
        aria-orientation="vertical"
        data-list-open={list.open || undefined}
        onPointerEnter={list.railPointer}
        onPointerMove={list.railPointer}
        onPointerLeave={list.railPointerLeave}
        onPointerDown={list.cancelOpen}
        onWheel={(event) => scrollListFromRail(event, panelRef.current)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            rail.onFocusItem(null)
          }
        }}
        onKeyDown={(event) => {
          if (event.defaultPrevented || tabId === null) {
            return
          }
          if (event.altKey && event.key === 'ArrowDown') {
            if (enabled && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
              event.preventDefault()
              list.openFromKeyboard(tabId)
            }
            return
          }
          if (event.key === 'Escape') {
            if (list.open) {
              event.preventDefault()
              event.stopPropagation()
              list.close()
            } else {
              list.cancelOpen()
            }
            return
          }
          // Through every message, not only the drawn ticks: a long thread samples them.
          const next = railKeyStep(event.key, positions.get(tabId) ?? 0, items.length)
          if (next === null) {
            return
          }
          event.preventDefault()
          const item = items[next]
          if (item && !focusTick(item.id)) {
            focusRequest.current = item.id
            rail.onFocusItem(item.id)
          }
        }}
        className="group/rail absolute top-1/2 right-2.5 z-10 flex w-6 -translate-y-1/2 flex-col"
      >
        {ticks.map((item) => {
          const pending = item.id === pendingId
          const tabStop = item.id === tabId
          const opensList = enabled && tabStop
          return (
            <button
              key={item.id}
              type="button"
              data-native-chat-rail-tick={item.id}
              tabIndex={tabStop ? 0 : -1}
              aria-label={t(
                'components.native-chat.railTickLabel',
                'Message {{index}} of {{count}}: {{text}}',
                {
                  index: (positions.get(item.id) ?? 0) + 1,
                  count: items.length,
                  text: nativeChatRailItemLabel(item, t)
                }
              )}
              aria-expanded={opensList ? list.open : undefined}
              aria-controls={opensList && list.open ? panelId : undefined}
              aria-keyshortcuts={opensList ? 'Alt+ArrowDown' : undefined}
              aria-current={item.id === rail.activeId ? 'true' : undefined}
              aria-busy={pending || undefined}
              // A click leaves the caret in the composer.
              onMouseDown={(event) => event.preventDefault()}
              onFocus={() => rail.onFocusItem(item.id)}
              onClick={() => jumpTo(item)}
              // Padding, not a gap, so the pointer never falls between two ticks; 4.5px + 2px tick keeps the 11px hit height.
              className="flex w-full shrink-0 cursor-pointer items-center justify-center rounded-sm py-[4.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden
                className={cn(
                  'h-[2px] rounded-full transition-[width,background-color] duration-150 ease-out motion-reduce:transition-none',
                  item.id === rail.activeId
                    ? 'w-2.5 bg-foreground/30 group-hover/rail:w-5 group-hover/rail:bg-foreground group-has-focus-visible/rail:w-5 group-has-focus-visible/rail:bg-foreground group-data-list-open/rail:w-5 group-data-list-open/rail:bg-foreground'
                    : 'w-2 bg-foreground/18 group-hover/rail:w-3 group-hover/rail:bg-foreground/50 group-has-focus-visible/rail:w-3 group-has-focus-visible/rail:bg-foreground/50 group-data-list-open/rail:w-3 group-data-list-open/rail:bg-foreground/50',
                  pending &&
                    'animate-pulse bg-foreground/50 motion-reduce:animate-none motion-reduce:opacity-60'
                )}
              />
            </button>
          )
        })}
      </div>
      {list.open ? (
        <NativeChatRailMessagePanel
          panelRef={panelRef}
          panelId={panelId}
          items={items}
          positions={positions}
          activeId={rail.activeId}
          jump={jump}
          mode={list.mode}
          focusRequest={list.focusRequest}
          onSelect={jumpTo}
          onPick={pick}
          onEscape={() => {
            if (openerId !== null) {
              focusTick(openerId)
            }
            list.close()
          }}
          onPromote={() => list.promote(tabId)}
          onFocusLeave={list.close}
          onPointerEnter={list.panelPointerEnter}
          onPointerLeave={list.panelPointerLeave}
        />
      ) : null}
    </>
  )
})
