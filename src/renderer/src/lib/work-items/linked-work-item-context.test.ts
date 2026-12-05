import { describe, expect, it } from 'vitest'
import {
  buildLinearLaunchContextBlock,
  resolveQuickCreateLinkedWorkItemPrompt
} from './linked-work-item-context'

const url = 'https://linear.app/acme/issue/ENG-42/fix-login'

describe('buildLinearLaunchContextBlock', () => {
  it('asks the agent to check the issue and propose a plan before implementing', () => {
    const block = buildLinearLaunchContextBlock({ identifier: 'ENG-42', url })

    expect(block?.startsWith(`Work on Linear issue ENG-42: ${url}\n\n`)).toBe(true)
    expect(block).toContain('Check its assumptions against the current codebase')
    expect(block).toContain('Propose an implementation plan.')
    expect(block).toMatch(/wait for my confirmation before implementing\.$/)
  })

  it('names the issue by whichever of identifier and URL is present', () => {
    expect(buildLinearLaunchContextBlock({ identifier: 'ENG-42', url: '' })).toMatch(
      /^Work on Linear issue ENG-42\n\n/
    )
    expect(
      buildLinearLaunchContextBlock({ identifier: undefined, url })?.startsWith(
        `Work on Linear issue: ${url}\n\n`
      )
    ).toBe(true)
    expect(buildLinearLaunchContextBlock({ identifier: ' ', url: ' ' })).toBeNull()
  })
})

describe('resolveQuickCreateLinkedWorkItemPrompt', () => {
  it('sends the note and the Linear instructions instead of drafting them', () => {
    const { prompt, draftPrompt } = resolveQuickCreateLinkedWorkItemPrompt(
      { provider: 'linear', number: 42, url, linearIdentifier: 'ENG-42' },
      'Focus on the API side.'
    )

    expect(draftPrompt).toBeNull()
    expect(prompt).toMatch(/^Focus on the API side\.\n\nWork on Linear issue ENG-42: /)
    expect(prompt.endsWith('before implementing.')).toBe(true)
  })

  it('keeps other linked items as drafts', () => {
    const githubUrl = 'https://github.com/acme/app/issues/7'
    expect(
      resolveQuickCreateLinkedWorkItemPrompt({ provider: 'github', number: 7, url: githubUrl }, '')
    ).toEqual({ prompt: '', draftPrompt: githubUrl })
  })
})
