import { describe, expect, it } from 'vitest'
import {
  buildLinearLaunchContextBlock,
  getLaunchableWorkItemDraftContent,
  resolveQuickCreateLinkedWorkItemPrompt
} from './linked-work-item-context'

const url = 'https://linear.app/acme/issue/ENG-42/fix-login'

describe('buildLinearLaunchContextBlock', () => {
  it('calls the linear-issue skill with the issue identifier', () => {
    expect(buildLinearLaunchContextBlock({ identifier: 'ENG-42', url })).toBe(
      '/linear-issue ENG-42'
    )
  })

  it('falls back to the URL, and to nothing without either', () => {
    expect(buildLinearLaunchContextBlock({ identifier: undefined, url })).toBe(
      `/linear-issue ${url}`
    )
    expect(buildLinearLaunchContextBlock({ identifier: ' ', url: ' ' })).toBeNull()
  })
})

describe('getLaunchableWorkItemDraftContent', () => {
  it('drafts the skill call for a direct launch', () => {
    expect(
      getLaunchableWorkItemDraftContent({ provider: 'linear', url, linearIdentifier: 'ENG-42' })
    ).toBe('/linear-issue ENG-42\n')
  })
})

describe('resolveQuickCreateLinkedWorkItemPrompt', () => {
  const linear = { provider: 'linear', number: 42, url, linearIdentifier: 'ENG-42' } as const

  it('sends the skill call instead of drafting it', () => {
    expect(resolveQuickCreateLinkedWorkItemPrompt(linear, '')).toEqual({
      prompt: '/linear-issue ENG-42',
      draftPrompt: null
    })
  })

  it('puts the note after the skill call so the slash command still runs', () => {
    expect(resolveQuickCreateLinkedWorkItemPrompt(linear, 'Focus on the API side.')).toEqual({
      prompt: '/linear-issue ENG-42\n\nFocus on the API side.',
      draftPrompt: null
    })
  })

  it('puts a typed prompt below the skill call and leaves the note out', () => {
    expect(
      resolveQuickCreateLinkedWorkItemPrompt(linear, 'Workspace note.', ' Fix the redirect. ')
    ).toEqual({
      prompt: '/linear-issue ENG-42\n\nFix the redirect.',
      draftPrompt: null
    })
  })

  it('keeps other linked items as drafts', () => {
    const githubUrl = 'https://github.com/acme/app/issues/7'
    expect(
      resolveQuickCreateLinkedWorkItemPrompt({ provider: 'github', number: 7, url: githubUrl }, '')
    ).toEqual({ prompt: '', draftPrompt: githubUrl })
  })
})
