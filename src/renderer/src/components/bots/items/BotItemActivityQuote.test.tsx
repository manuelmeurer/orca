// @vitest-environment happy-dom

import { useRef } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { makeTestBotItem } from '../../../../../shared/bots/items/bot-item.test-fixture'
import type { BotItemEvent } from '../../../../../shared/bots/items/bot-items'
import { fixtureCos } from '../../../component-fixtures/fixture-bot-panel'
import { DICTATION_CONTROL_EVENT } from '../../dictation/dictation-control-events'
import { createDictationKeptRecording } from '../../dictation/dictation-kept-recording'
import { initialDictationSession } from '../../dictation/dictation-session-machine'
import { createDictationTranscriptDelivery } from '../../dictation/dictation-transcript-delivery'
import { useDictationQueuedSend } from '../../dictation/use-dictation-queued-send'
import { NativeChatSelectionQuote } from '../../native-chat/selection-quotes/NativeChatSelectionQuote'
import { writeNativeChatDraftCache } from '@/store/native-chat/drafts/native-chat-draft-views'
import { BotItemActivityList } from './activity/BotItemActivityList'
import { BotItemCommentBox, type BotItemCommentBoxHandle } from './comments/BotItemCommentBox'
import { botItemCommentDraftScope } from './comments/bot-item-comment-draft'
import { BotItemOfflineContext } from './bot-item-offline-context'

const COMMENT = 'Approve the first two; hold the rest.'
const events: BotItemEvent[] = [
  {
    id: 'e1',
    kind: 'commented',
    actor: { kind: 'owner' },
    data: { text: `${COMMENT}\nThen rebase.` },
    at: 0
  }
]

afterEach(() => {
  window.getSelection()?.removeAllRanges()
  cleanup()
})

function selectText(text: string): void {
  const node = screen.getByText(text, { exact: false })
  const range = document.createRange()
  range.selectNodeContents(node)
  const selection = window.getSelection()!
  selection.removeAllRanges()
  selection.addRange(range)
  act(() => {
    document.dispatchEvent(new Event('selectionchange'))
    fireEvent.mouseUp(window, { button: 0, detail: 1, clientX: 10, clientY: 10 })
  })
}

/** A dictation into the comment box: a send then stops it and waits for its last words. */
function Dictation(): null {
  const session = useRef({
    ...initialDictationSession,
    phase: 'listening' as const,
    run: 1,
    sessionId: '1'
  })
  const kept = useRef(createDictationKeptRecording(null, createDictationTranscriptDelivery(), {}))
  useDictationQueuedSend(session, kept)
  return null
}

function ItemPage({
  onSend,
  offline = false,
  dictating = false
}: {
  onSend: React.ComponentProps<typeof BotItemCommentBox>['onSend']
  offline?: boolean
  dictating?: boolean
}): React.JSX.Element {
  const root = useRef<HTMLDivElement | null>(null)
  const box = useRef<BotItemCommentBoxHandle | null>(null)
  const item = makeTestBotItem(1)
  return (
    <TooltipProvider>
      {dictating && <Dictation />}
      <div ref={root}>
        <BotItemActivityList bot={fixtureCos} item={item} events={events} />
        <NativeChatSelectionQuote rootRef={root} composerRef={box} enabled />
        <BotItemOfflineContext value={offline}>
          <BotItemCommentBox
            ref={box}
            bot={fixtureCos}
            item={item}
            attachTo={null}
            onSend={onSend}
          />
        </BotItemOfflineContext>
      </div>
    </TooltipProvider>
  )
}

// The box sends what it last rendered, so the quote must render before the reply is sent.
it('comments the selection quoted below the draft, with no under it, as the send button would', async () => {
  writeNativeChatDraftCache(botItemCommentDraftScope(fixtureCos, makeTestBotItem(1).uid), 'Draft')
  const onSend = vi.fn()
  render(<ItemPage onSend={onSend} />)
  selectText(COMMENT)
  fireEvent.click(await screen.findByRole('button', { name: 'Reply no' }))
  expect(onSend).toHaveBeenCalledWith(
    `Draft\n\n> ${COMMENT}\n> Then rebase.\n\nno`,
    [],
    null,
    expect.anything()
  )
})

// The online dictation row proves that a stopped dictation would be seen here.
it.each([
  { offline: true, dictating: false, stops: 0 },
  { offline: true, dictating: true, stops: 0 },
  { offline: false, dictating: true, stops: 1 }
])(
  'an offline quick reply sends nothing and stops no dictation, as the send button would (offline: $offline, dictating: $dictating)',
  async ({ offline, dictating, stops }) => {
    writeNativeChatDraftCache(botItemCommentDraftScope(fixtureCos, makeTestBotItem(1).uid), 'Draft')
    const onSend = vi.fn()
    const onControl = vi.fn()
    document.addEventListener(DICTATION_CONTROL_EVENT, onControl)
    try {
      render(<ItemPage onSend={onSend} offline={offline} dictating={dictating} />)
      selectText(COMMENT)
      fireEvent.click(await screen.findByRole('button', { name: 'Reply no' }))
      expect(onControl).toHaveBeenCalledTimes(stops)
      expect(onSend).not.toHaveBeenCalled()
    } finally {
      document.removeEventListener(DICTATION_CONTROL_EVENT, onControl)
    }
  }
)
