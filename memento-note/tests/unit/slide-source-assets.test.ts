import { describe, expect, it } from 'vitest'
import { extractFormulas, extractSourceAssets } from '@/lib/ai/services/slide-source-assets'

describe('extractFormulas for STEM notes', () => {
  it('extracts display math $$...$$', () => {
    const text = 'On étudie $$\\frac{dy}{dx} + P(x)y = Q(x)$$ et la solution.'
    const f = extractFormulas(text)
    expect(f.some((x) => x.includes('dy') || x.includes('frac'))).toBe(true)
  })

  it('extracts equation-like lines', () => {
    const text = "La dérivée:\ny' + 2y = e^x\nPuis on intègre."
    const f = extractFormulas(text)
    expect(f.length).toBeGreaterThan(0)
  })

  it('flags math domain for differential equations notes', () => {
    const assets = extractSourceAssets(
      "Cours sur les équations différentielles. $$y' + P(x)y = Q(x)$$. Méthode du facteur intégrant.",
    )
    expect(assets.hasMath).toBe(true)
    expect(assets.formulas.length).toBeGreaterThan(0)
  })
})
