import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { NativeChatMessageList } from '../../NativeChatMessageList'
import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'

const STARTED_AT = Date.UTC(2026, 10, 20, 15, 0)
const PROMPTS = [
  'Make the rail calmer when the chat is long',
  'Why does the sidebar flicker on resize?',
  'Can you explain how paging older history works in the transcript window and where the rail fits?',
  'Fix the typo in the settings page'
]

function chat(count: number): NativeChatMessage[] {
  return Array.from({ length: count }, (_, index): NativeChatMessage[] => {
    const at = STARTED_AT + index * 7 * 60_000
    const text = `${PROMPTS[index % PROMPTS.length]} (${index + 1})`
    const reply = 'Done. The change is in and the checks pass.'
    return [
      {
        id: `u${index}`,
        role: 'user',
        source: 'transcript',
        timestamp: at,
        blocks: [{ type: 'text', text }]
      },
      {
        id: `a${index}`,
        role: 'assistant',
        source: 'transcript',
        timestamp: at + 60_000,
        blocks: [{ type: 'text', text: reply }]
      }
    ]
  }).flat()
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

async function hoverRail(frame: HTMLElement): Promise<void> {
  // Let the window measure and the rail mount before the pointer arrives.
  await pause(300)
  frame
    .querySelector('[data-native-chat-rail]')
    ?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
  await pause(700)
  if (!frame.querySelector('[data-native-chat-rail-panel]')) {
    throw new Error('The message list did not open')
  }
}

function Chat({ count, height = 640 }: { count: number; height?: number }): React.JSX.Element {
  return (
    <div className="flex flex-col" style={{ height }}>
      <NativeChatMessageList
        session={{
          messages: chat(count),
          agent: 'claude',
          sessionId: 'fixture',
          status: 'ready',
          readPhase: 'ready',
          hasMore: false,
          loadingEarlier: false,
          olderHistoryGeneration: 0,
          loadEarlier: async () => 'applied'
        }}
        isWorking={false}
        expandSignal={false}
      />
    </div>
  )
}

export const rest = defineFixture({
  width: 760,
  render: () => <Chat count={12} />,
  interact: () => pause(300)
})

export const shortChat = defineFixture({
  width: 760,
  render: () => <Chat count={3} />,
  interact: hoverRail
})

export const longChat = defineFixture({
  width: 760,
  render: () => <Chat count={180} />,
  interact: hoverRail
})

export const shortPane = defineFixture({
  width: 580,
  render: () => <Chat count={12} height={140} />,
  interact: hoverRail
})
