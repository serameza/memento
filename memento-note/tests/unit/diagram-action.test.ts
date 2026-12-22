import { describe, it, expect, vi, beforeEach } from 'vitest'

// The block-menu action: auth, consent, usage record, then the shared diagram service (mocked here).
const state = vi.hoisted(() => ({
  userId: 'u1' as string | null,
  consent: true,
  recorded: [] as { feature: string }[],
  generate: vi.fn(async (_params: unknown) => ({ canvasId: 'canvas-1', title: 'T' })),
}))

vi.mock('@/auth', () => ({
  auth: async () => (state.userId ? { user: { id: state.userId } } : null),
}))
vi.mock('@/lib/consent/server-consent', () => ({ hasUserAiConsent: async () => state.consent }))
vi.mock('@/lib/ai/usage/context', () => ({
  runWithAiUsage: async ({ feature }: { feature: string }, fn: () => Promise<unknown>) => {
    state.recorded.push({ feature })
    return fn()
  },
}))
vi.mock('@/lib/ai/services/diagram-generator.service', async () => {
  class DiagramGenerationError extends Error {}
  return {
    DiagramGenerationError,
    generateDiagram: (params: unknown) => state.generate(params),
    passageToDiagramSource: (text: string) => {
      if (text.split(/\s+/).length < 8) throw new DiagramGenerationError('SOURCE_TOO_SHORT')
      return { text, images: [], wordCount: 8, truncated: false }
    },
  }
})

import { generateDiagramFromText } from '@/app/actions/diagram'

const PASSAGE = 'Le client signe le devis, puis nous lançons l’atelier de cadrage.'

beforeEach(() => {
  state.userId = 'u1'
  state.consent = true
  state.recorded = []
  state.generate.mockClear()
  state.generate.mockImplementation(async () => ({ canvasId: 'canvas-1', title: 'T' }))
})

describe('generateDiagramFromText', () => {
  it('records the usage and draws the passage with the note as context', async () => {
    const res = await generateDiagramFromText(PASSAGE, 'n1')
    expect(res).toEqual({ success: true, canvasId: 'canvas-1' })
    expect(state.recorded).toEqual([{ feature: 'excalidraw_generate' }])
    expect(state.generate).toHaveBeenCalledWith({ userId: 'u1', text: PASSAGE, noteIds: ['n1'] })
  })

  it('stops without session or consent', async () => {
    state.consent = false
    expect(await generateDiagramFromText(PASSAGE)).toEqual({
      success: false,
      code: 'AI_CONSENT_REQUIRED',
    })
    state.userId = null
    expect(await generateDiagramFromText(PASSAGE)).toEqual({ success: false, code: 'UNAUTHORIZED' })
    expect(state.recorded).toHaveLength(0)
  })

  it('refuses a passage too short to draw', async () => {
    const res = await generateDiagramFromText('Budget et planning')
    expect(res).toMatchObject({
      success: false,
      code: 'SOURCE_TOO_SHORT',
      errorKey: 'blockAction.createDiagramEmpty',
    })
    expect(state.recorded).toHaveLength(0)
  })

  it('maps model failures to a code, never raw text', async () => {
    state.generate.mockRejectedValueOnce(new Error('Model did not return valid JSON'))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await generateDiagramFromText(PASSAGE)
    spy.mockRestore()
    expect(res).toEqual({
      success: false,
      code: 'GENERATION_FAILED',
      errorKey: 'blockAction.createDiagramFailed',
    })
  })
})
