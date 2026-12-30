// @vitest-environment happy-dom

import { act, useMemo, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import userEvent from '@testing-library/user-event'
import { fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getOverlayFocusOwners } from '@/lib/overlay-interaction/overlay-focus-ownership'
import { NativeChatContextClearFade } from '../../conversation/projection/NativeChatContextClearFade'
import type { NativeChatTranscriptSlot } from '../../conversation/slots/native-chat-transcript-slots'
import type {
  NativeChatRailItem,
  NativeChatRailOutlineEntry
} from './native-chat-message-rail-items'
import { NativeChatMessageRail } from './NativeChatMessageListRail'
import { useNativeChatMessageRail } from './use-native-chat-message-rail'

// Rail and hook together in a tall pane, as NativeChatMessageList renders them.

type Props = {
  loaded: number
  outline?: number
  listEnabled?: boolean
  clearing?: boolean
  onSelect: (item: NativeChatRailItem) => void
}

function slotsOf(loaded: number, from: number): NativeChatTranscriptSlot[] {
  return Array.from(
    { length: loaded },
    (_, index) =>
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the rail reads only these slot and message fields.
      ({
        kind: 'message',
        turnKey: `m${from + index}`,
        message: {
          id: `m${from + index}`,
          role: 'user',
          source: 'transcript',
          timestamp: Date.UTC(2026, 10, 20, 9, index),
          blocks: [{ type: 'text', text: `prompt ${from + index + 1}` }]
        }
      }) as unknown as NativeChatTranscriptSlot
  )
}

function Rail({ loaded, outline = 0, listEnabled = true, onSelect }: Props): React.JSX.Element {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const slots = useMemo(() => slotsOf(loaded, outline), [loaded, outline])
  const entries = useMemo<NativeChatRailOutlineEntry[]>(
    () =>
      Array.from({ length: outline }, (_, index) => ({
        id: `m${index}`,
        slotIndex: null,
        text: `older ${index + 1}`,
        hasImages: false,
        timestamp: null
      })),
    [outline]
  )
  const turnRows = useMemo(() => ({ messages: [], turnKeys: [] }), [])
  const rail = useNativeChatMessageRail({
    scrollRef,
    slots,
    turnRows,
    virtualItems: [],
    outline: entries
  })
  return (
    <div className="relative">
      <div ref={scrollRef} data-native-chat-scroll />
      <NativeChatMessageRail rail={rail} onSelect={onSelect} listEnabled={listEnabled} />
      <button type="button">Jump to latest</button>
    </div>
  )
}

function Harness(props: Props): React.JSX.Element {
  return (
    <>
      <textarea aria-label="composer" defaultValue="hello world" />
      <NativeChatContextClearFade clearing={props.clearing ?? false}>
        <Rail {...props} />
      </NativeChatContextClearFade>
    </>
  )
}

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
const onSelect = vi.fn<(item: NativeChatRailItem) => void>()

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  // Testing Library drains its own setTimeout(0) after user-event only under jest-named fake timers.
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) })
  // A 800×900 pane; every box lays out at 300×400 so the list has a window to render, its rows at 28 or 44.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(900)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement
  ) {
    return this.dataset.index === undefined ? 400 : Number(this.dataset.index) % 2 === 0 ? 28 : 44
  })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 400))
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  onSelect.mockReset()
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function render(props: Omit<Props, 'onSelect'>): void {
  act(() => root.render(<Harness {...props} onSelect={onSelect} />))
}

const ticks = (): HTMLButtonElement[] =>
  Array.from(container.querySelectorAll<HTMLButtonElement>('[data-native-chat-rail-tick]'))
const panel = (): HTMLElement | null => container.querySelector('[data-native-chat-rail-panel]')
const filter = (): HTMLInputElement | null =>
  container.querySelector('[data-native-chat-rail-panel] input')
const composer = (): HTMLTextAreaElement => container.querySelector('textarea')!
const tabStop = (): HTMLButtonElement => ticks().find((tick) => tick.tabIndex === 0)!

function hoverRail(): void {
  const rail = container.querySelector('[data-native-chat-rail]')!
  act(() => {
    fireEvent.pointerOver(rail, { pointerType: 'mouse' })
  })
}

function wait(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function user() {
  return userEvent.setup({ delay: null })
}

function leaveRail(): void {
  act(() => {
    fireEvent.pointerOut(container.querySelector('[data-native-chat-rail]')!, {
      pointerType: 'mouse',
      relatedTarget: composer()
    })
  })
}

function moveOnRail(buttons = 0): void {
  act(() => {
    fireEvent.pointerMove(ticks()[0]!, { pointerType: 'mouse', buttons })
  })
}

function press(tick: HTMLElement): void {
  act(() => {
    fireEvent.pointerDown(tick, { pointerType: 'mouse', buttons: 1 })
  })
}

const rows = (): HTMLElement[] =>
  Array.from(panel()?.querySelectorAll<HTMLElement>('[id*="-opt-"]') ?? [])

describe('hovering the rail', () => {
  it.each([1, 3, 12])('lists all %i messages at once, with no wheel preview', (loaded) => {
    render({ loaded })
    expect(ticks()).toHaveLength(loaded)
    hoverRail()
    wait(100)
    expect(rows()).toHaveLength(loaded)
    expect(rows().at(-1)?.textContent).toContain(`prompt ${loaded}`)
    expect(filter()).not.toBeNull()
    expect(container.querySelector('[data-native-chat-rail-preview]')).toBeNull()
  })

  it('stacks rows by their own height, and filtering keeps the list as tall', async () => {
    const keys = user()
    render({ loaded: 4 })
    hoverRail()
    wait(100)
    const tops = rows().map((row) =>
      Number.parseFloat(row.style.transform.replace('translateY(', ''))
    )
    expect(tops.map((top) => Math.round(top - tops[0]!))).toEqual([0, 28, 72, 100])
    const height = (): string | undefined =>
      container.querySelector<HTMLElement>('[data-native-chat-rail-list]')?.style.height
    const full = height()
    expect(Math.round(Number.parseFloat(full!) - tops[0]! * 2)).toBe(144)
    await keys.click(filter()!)
    await keys.keyboard('prompt 1')
    expect(rows()).toHaveLength(1)
    expect(height()).toBe(full)
  })

  it('opens nothing for a pointer that only crosses the ticks, and closes after it leaves', () => {
    render({ loaded: 12 })
    hoverRail()
    wait(99)
    leaveRail()
    wait(1000)
    expect(panel()).toBeNull()
    hoverRail()
    wait(100)
    expect(panel()).not.toBeNull()
    leaveRail()
    wait(150)
    expect(panel()).toBeNull()
  })

  it('jumps to each clicked message, stays open and leaves the caret in the composer', async () => {
    const keys = user()
    render({ loaded: 12 })
    act(() => {
      composer().focus()
      composer().setSelectionRange(5, 5)
    })
    hoverRail()
    wait(100)
    expect(getOverlayFocusOwners()).toEqual([])
    await keys.click(rows()[2]!)
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'm2' }))
    wait(1000)
    expect(panel()).not.toBeNull()
    await keys.click(rows()[4]!)
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'm4' }))
    expect(document.activeElement).toBe(composer())
    expect(composer().selectionStart).toBe(5)
    await keys.hover(composer())
    wait(150)
    expect(panel()).toBeNull()
  })

  it('keeps the filter and its focus when a match is clicked', async () => {
    const keys = user()
    render({ loaded: 12 })
    hoverRail()
    wait(100)
    await keys.click(filter()!)
    await keys.keyboard('prompt 1')
    const matches = rows().length
    await keys.click(rows()[1]!)
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(rows()).toHaveLength(matches)
    expect(filter()?.value).toBe('prompt 1')
    expect(document.activeElement).toBe(filter())
    act(() => composer().focus())
    expect(panel()).toBeNull()
  })

  it('a press on a tick cancels the wait', () => {
    render({ loaded: 12 })
    hoverRail()
    wait(50)
    press(ticks()[4]!)
    wait(1000)
    expect(panel()).toBeNull()
  })

  it('stays closed after a tick click until the pointer leaves the ticks and returns', () => {
    render({ loaded: 12 })
    hoverRail()
    wait(50)
    press(ticks()[4]!)
    act(() => {
      fireEvent.click(ticks()[4]!)
    })
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'm4' }))
    moveOnRail()
    wait(1000)
    expect(panel()).toBeNull()
    leaveRail()
    hoverRail()
    wait(100)
    expect(panel()).not.toBeNull()
  })

  it('a tick click jumps and keeps the open list, until the pointer leaves', () => {
    render({ loaded: 12 })
    hoverRail()
    wait(100)
    press(ticks()[4]!)
    act(() => {
      fireEvent.click(ticks()[4]!)
    })
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'm4' }))
    wait(1000)
    expect(panel()).not.toBeNull()
    leaveRail()
    wait(150)
    expect(panel()).toBeNull()
  })

  it('a tick click moves the list to that message, also after a row was clicked', async () => {
    const keys = user()
    render({ loaded: 12 })
    hoverRail()
    wait(100)
    await keys.click(filter()!)
    await keys.click(rows()[2]!)
    act(() => {
      fireEvent.click(ticks()[7]!)
    })
    expect(filter()?.getAttribute('aria-activedescendant')).toContain('m7')
    expect(document.activeElement).toBe(filter())
    await keys.keyboard('{ArrowUp}')
    expect(filter()?.getAttribute('aria-activedescendant')).toContain('m6')
    act(() => {
      fireEvent.click(ticks()[7]!)
    })
    expect(filter()?.getAttribute('aria-activedescendant')).toContain('m7')
  })

  it('a tick click for a message the filter hides leaves the list where it is', async () => {
    const keys = user()
    render({ loaded: 12 })
    hoverRail()
    wait(100)
    await keys.click(filter()!)
    await keys.keyboard('prompt 1{ArrowDown}')
    const place = filter()?.getAttribute('aria-activedescendant')
    expect(place).toContain('m9')
    act(() => {
      fireEvent.click(ticks()[4]!)
    })
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'm4' }))
    expect(filter()?.getAttribute('aria-activedescendant')).toBe(place)
  })

  it('opens after a drag is released over the ticks, 100ms from the first move', () => {
    render({ loaded: 12 })
    act(() => {
      fireEvent.pointerOver(container.querySelector('[data-native-chat-rail]')!, {
        pointerType: 'mouse',
        buttons: 1
      })
    })
    moveOnRail(1)
    wait(1000)
    expect(panel()).toBeNull()
    moveOnRail()
    wait(60)
    moveOnRail()
    wait(40)
    expect(panel()).not.toBeNull()
  })

  it('filters older messages that are not loaded yet, and a pick pages them in', async () => {
    const keys = user()
    render({ loaded: 5, outline: 35 })
    expect(ticks()).toHaveLength(20)
    hoverRail()
    wait(100)
    await keys.click(filter()!)
    // Typing keeps the list open once the pointer is gone.
    leaveRail()
    wait(500)
    await keys.keyboard('older 7')
    expect(panel()?.textContent).toContain('1 of 40')
    await keys.keyboard('{Enter}')
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'm6', slotIndex: null })
    )
    expect(panel()).toBeNull()
  })

  it.each([
    ['the pane hides', { listEnabled: false }],
    ['a /clear starts', { clearing: true }]
  ])('closes when %s', (_, change) => {
    render({ loaded: 12 })
    hoverRail()
    wait(100)
    expect(panel()).not.toBeNull()
    render({ loaded: 12, ...change })
    expect(panel()).toBeNull()
    wait(1000)
    expect(panel()).toBeNull()
  })
})

describe('rail keys', () => {
  it('opens the list from a tick, and Escape clears the filter, then returns to that tick', async () => {
    const keys = user()
    render({ loaded: 30, outline: 150 })
    act(() => tabStop().focus())
    await keys.keyboard('{Home}{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Message 4 of 180: older 4')
    await keys.keyboard('{Alt>}{ArrowDown}{/Alt}')
    expect(document.activeElement).toBe(filter())
    expect(panel()?.getAttribute('role')).toBe('dialog')
    await keys.keyboard('p{Escape}')
    expect(filter()?.value).toBe('')
    await keys.keyboard('{Escape}')
    expect(panel()).toBeNull()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Message 4 of 180: older 4')
  })

  it('Home and End at the ends never pull focus back from the composer', async () => {
    const keys = user()
    render({ loaded: 12 })
    act(() => ticks().at(-1)!.focus())
    await keys.keyboard('{End}')
    act(() => composer().focus())
    expect(document.activeElement).toBe(composer())
    act(() => ticks()[0]!.focus())
    await keys.keyboard('{Home}')
    act(() => composer().focus())
    render({ loaded: 13 })
    expect(document.activeElement).toBe(composer())
  })

  it('Escape on a tick cancels the wait, and moves over the ticks do not restart it', async () => {
    const keys = user()
    render({ loaded: 12 })
    act(() => tabStop().focus())
    hoverRail()
    wait(50)
    await keys.keyboard('{Escape}')
    moveOnRail()
    wait(1000)
    expect(panel()).toBeNull()
  })

  it('Enter jumps to the highlighted message and returns focus to the tick', async () => {
    const keys = user()
    render({ loaded: 12 })
    const opener = tabStop()
    act(() => opener.focus())
    await keys.keyboard('{Alt>}{ArrowDown}{/Alt}prompt 7{Enter}')
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'm6' }))
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(opener)
  })
})
