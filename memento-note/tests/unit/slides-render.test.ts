import { describe, expect, it } from 'vitest'
import { renderDeckHtml } from '@/lib/slides/render-html'
import { renderDeckPptx, latexToUnicode } from '@/lib/slides/render-pptx'
import type { Deck } from '@/lib/slides/spec'

const deck: Deck = {
  version: 2,
  title: 'Test <deck>',
  theme: 'papier',
  lang: 'fr',
  slides: [
    { layout: 'title', title: 'Titre', subtitle: 'Sous-titre' },
    {
      layout: 'points',
      title: 'Hausse de 30 %',
      points: [{ text: 'Un <b>point</b>' }, { text: 'Deux', detail: 'détail' }],
      notes: 'Dire "ceci"',
    },
    { layout: 'formula', title: 'Formule', formulas: [{ latex: '\\frac{a}{b}' }] },
    {
      layout: 'chart',
      title: 'Graphique',
      kind: 'bar',
      data: [
        { label: 'A', value: 1 },
        { label: 'B', value: 2 },
      ],
    },
    { layout: 'takeaways', title: 'Fin', points: ['x', 'y'] },
  ],
}

describe('renderDeckHtml', () => {
  it('renders every slide, escapes text and renders formulas on the server', () => {
    const html = renderDeckHtml(deck)
    expect(html.match(/<section class="slide/g)).toHaveLength(5)
    expect(html).toContain('Un &lt;b&gt;point&lt;/b&gt;')
    expect(html).not.toContain('<b>point</b>')
    expect(html).toContain('class="katex')
    expect(html).toContain('data-notes="Dire &quot;ceci&quot;"')
    expect(html).toContain('30 %')
  })

  it('keeps money as text and lays out right-to-left decks', () => {
    const usd: Deck = {
      ...deck,
      lang: 'en',
      slides: [
        deck.slides[0]!,
        { layout: 'takeaways', title: 'Goal', points: ['From $150 a session to $9,000/month'] },
      ],
    }
    const html = renderDeckHtml(usd)
    expect(html).toContain('From $150 a session to $9,000/month')
    expect(html).not.toContain('katex.min.css')
    expect(html).toContain('Speaker notes')

    const fa = renderDeckHtml({ ...deck, lang: 'fa', title: 'ارائه' })
    expect(fa).toContain('<html lang="fa" dir="rtl">')
    expect(fa).toContain('<span dir="ltr">2 / 5</span>')
  })
})

describe('renderDeckPptx', () => {
  it('produces a PowerPoint file', async () => {
    const buf = await renderDeckPptx(deck, { userId: 'u' })
    expect(buf.subarray(0, 2).toString()).toBe('PK')
  })

  it('writes formulas in Unicode', () => {
    expect(latexToUnicode('x^2 + \\alpha_1 \\leq \\frac{a}{b}')).toBe('x² + α₁ ≤ (a)/(b)')
  })
})
