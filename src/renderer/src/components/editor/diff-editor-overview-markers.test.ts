import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const diffViewerOptions = readFileSync(
  join(__dirname, 'diff/monaco-view/use-diff-viewer-editor-options.ts'),
  'utf8'
)

describe('Diff editor overview markers', () => {
  it('keeps the green/red diff overview', () => {
    expect(diffViewerOptions).toMatch(/renderOverviewRuler: true/)
  })

  it('hides the inner editor overview ruler beside it', () => {
    expect(diffViewerOptions).toMatch(/overviewRulerLanes: 0/)
  })
})
