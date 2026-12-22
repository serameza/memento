import { describe, expect, it, vi } from 'vitest'

// generate.ts loads the database and AI clients; the prompt itself needs neither.
vi.mock('@/lib/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/config', () => ({ getSystemConfig: vi.fn() }))
vi.mock('@/lib/ai/factory', () => ({ getSlidesProvider: vi.fn() }))
vi.mock('@/lib/ai/json-output', () => ({ generateJson: vi.fn() }))

import { decodeSlideIntent, encodeSlideIntent, normalizeIntent } from '@/lib/slides/intent'
import { PURPOSE_GUIDE, buildPrompt } from '@/lib/slides/generate'

const source = {
  text: 'Notes de la réunion de lancement.',
  images: [],
  wordCount: 6,
  truncated: false,
}
const prompt = (purpose: string) =>
  buildPrompt({
    source,
    intent: normalizeIntent({ purpose }),
    language: 'French',
    range: { min: 4, max: 6 },
    notebook: false,
  })

describe('slide purposes', () => {
  it('accepts the client proposal and workshop purposes', () => {
    expect(normalizeIntent({ purpose: 'proposal' }).purpose).toBe('proposal')
    expect(normalizeIntent({ purpose: 'workshop' }).purpose).toBe('workshop')
    expect(
      decodeSlideIntent(encodeSlideIntent({ purpose: 'workshop', audience: 'team' })),
    ).toMatchObject({ purpose: 'workshop', audience: 'team' })
  })

  it('falls back to auto for a missing or unknown purpose', () => {
    expect(normalizeIntent({}).purpose).toBe('auto')
    expect(normalizeIntent(null).purpose).toBe('auto')
    expect(normalizeIntent({ purpose: 'keynote' }).purpose).toBe('auto')
  })

  it('puts the guidance of the chosen purpose in the prompt', () => {
    expect(prompt('proposal')).toContain(`Deck type: ${PURPOSE_GUIDE.proposal}`)
    expect(prompt('workshop')).toContain(`Deck type: ${PURPOSE_GUIDE.workshop}`)
    expect(prompt('keynote')).toContain(`Deck type: ${PURPOSE_GUIDE.auto}`)
  })

  it('gives structure only and forbids filling gaps', () => {
    expect(PURPOSE_GUIDE.proposal).toMatch(
      /context.*objectives.*scope and approach.*planning.*next steps/,
    )
    expect(PURPOSE_GUIDE.proposal).toMatch(/only what the notes say/)
    expect(PURPOSE_GUIDE.workshop).toMatch(
      /objectives.*modules or activities.*exercises.*takeaways/,
    )
    expect(PURPOSE_GUIDE.workshop).toMatch(/never invent/)
  })
})
