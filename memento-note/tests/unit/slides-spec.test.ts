import { describe, expect, it } from 'vitest'
import {
  deckFromStored,
  isNumberInSource,
  isQuoteInSource,
  normalizeDeck,
  sourceNumbers,
  splitInlineMath,
} from '@/lib/slides/spec'
import { noteToSource } from '@/lib/ai/note-source'

const ctx = (sourceText: string, images: { index: number; url: string; alt: string }[] = []) => ({
  sourceText,
  images,
  theme: 'papier' as const,
  lang: 'fr',
  maxSlides: 10,
})

describe('sourceNumbers', () => {
  it('reads French and English number formats', () => {
    const nums = sourceNumbers(
      'CA de 1 234,5 k€, croissance 12,5 %, 1,234.75 USD, en 2024 120 clients',
    )
    expect(isNumberInSource(1234.5, nums)).toBe(true)
    expect(isNumberInSource(12.5, nums)).toBe(true)
    expect(isNumberInSource(1234.75, nums)).toBe(true)
    expect(isNumberInSource(120, nums)).toBe(true)
    expect(isNumberInSource(2024, nums)).toBe(true)
    expect(isNumberInSource(0.125, nums)).toBe(true)
    expect(isNumberInSource(77, nums)).toBe(false)
  })
})

describe('normalizeDeck', () => {
  it('drops charts whose values are not in the note and keeps verified ones', () => {
    const source = 'Ventes : janvier 120, février 150, mars 180.'
    const { deck, fixes } = normalizeDeck(
      {
        title: 'Ventes du trimestre',
        slides: [
          { layout: 'title', title: 'Ventes du trimestre' },
          {
            layout: 'chart',
            title: 'Les ventes progressent',
            kind: 'bar',
            data: [
              { label: 'Jan', value: 120 },
              { label: 'Fév', value: 150 },
              { label: 'Mar', value: 180 },
            ],
          },
          {
            layout: 'chart',
            title: 'Inventé',
            kind: 'bar',
            data: [
              { label: 'A', value: 42 },
              { label: 'B', value: 99 },
            ],
          },
          {
            layout: 'points',
            title: 'Ce qu’il faut retenir',
            points: ['Hausse continue', { text: 'Mars record', detail: '180 ventes' }],
          },
        ],
      },
      ctx(source),
    )
    expect(deck.slides.map((s) => s.layout)).toEqual(['title', 'chart', 'points'])
    expect(fixes).toEqual([{ code: 'chart_unverified', slide: 3 }])
  })

  it('rejects invalid LaTeX and unknown images, adds a cover when missing', () => {
    const { deck } = normalizeDeck(
      {
        title: 'Dérivées',
        slides: [
          {
            layout: 'formula',
            title: 'La règle de base',
            formulas: [{ latex: "$f'(x) = n x^{n-1}$" }, { latex: '\\frac{' }],
          },
          { layout: 'image', title: 'Schéma', image: 3 },
          { layout: 'takeaways', title: 'À retenir', points: ['Dériver = pente'] },
        ],
      },
      ctx('f(x)=x^n'),
    )
    expect(deck.slides[0]!.layout).toBe('title')
    const formula = deck.slides.find((s) => s.layout === 'formula')
    expect(formula && formula.layout === 'formula' && formula.formulas).toHaveLength(1)
    expect(deck.slides.some((s) => s.layout === 'image')).toBe(false)
  })

  it('maps image numbers to the note images', () => {
    const { deck } = normalizeDeck(
      {
        title: 'T',
        slides: [
          { layout: 'title', title: 'T' },
          { layout: 'image', title: 'La cellule', image: 1, caption: 'Vue au microscope' },
        ],
      },
      ctx('', [{ index: 1, url: '/uploads/notes/u/a.png', alt: 'cellule' }]),
    )
    const img = deck.slides[1]
    expect(img?.layout === 'image' && img.image.url).toBe('/uploads/notes/u/a.png')
  })
})

describe('splitInlineMath', () => {
  it('finds real inline math', () => {
    expect(splitInlineMath('Aire $\\pi r^2$ du disque')).toEqual([
      { math: false, text: 'Aire ' },
      { math: true, text: '\\pi r^2' },
      { math: false, text: ' du disque' },
    ])
    expect(
      splitInlineMath('$x$ et $y$')
        .filter((p) => p.math)
        .map((p) => p.text),
    ).toEqual(['x', 'y'])
  })

  it('leaves money as text', () => {
    for (const text of [
      'Sessions at $150 leave Sam short of $9,000/month',
      'From $5 to $10',
      'Pay $1,500 (or $500 a month)',
      'US$20-$30',
    ]) {
      expect(splitInlineMath(text).every((p) => !p.math)).toBe(true)
    }
  })
})

describe('quotes', () => {
  const source =
    "Claire veut « arrêter d'éteindre des incendies ». Priorité : réduire le délai e-mail."

  it('recognises the note’s own words', () => {
    expect(isQuoteInSource('Arrêter d’éteindre des incendies', source)).toBe(true)
    expect(isQuoteInSource('Nous voulons un service client de classe mondiale', source)).toBe(false)
  })

  it('keeps verified quotes and shows invented ones without attribution', () => {
    const { deck, fixes } = normalizeDeck(
      {
        title: 'Kick-off',
        slides: [
          { layout: 'title', title: 'Kick-off' },
          {
            layout: 'quote',
            quote: "« Arrêter d'éteindre des incendies »",
            source: 'Claire',
            notes: 'Dire pourquoi',
          },
          {
            layout: 'quote',
            quote: 'Le client est roi',
            source: 'Claire',
            speakerNotes: 'Transition',
          },
        ],
      },
      ctx(source),
    )
    expect(deck.slides[1]).toMatchObject({
      layout: 'quote',
      quote: "Arrêter d'éteindre des incendies",
      source: 'Claire',
      notes: 'Dire pourquoi',
    })
    expect(deck.slides[2]).toMatchObject({
      layout: 'statement',
      statement: 'Le client est roi',
      notes: 'Transition',
    })
    expect(deck.slides[2]).not.toHaveProperty('source')
    expect(fixes).toEqual([{ code: 'quote_unverified', slide: 3 }])
  })
})

describe('deckFromStored', () => {
  it('converts decks saved by the previous generator', () => {
    const deck = deckFromStored({
      title: 'Ancien',
      theme: 'Midnight Cathedral',
      slides: [
        { type: 'title', title: 'Ancien', subtitle: 'sous-titre' },
        { type: 'bullets', title: 'Puces', items: ['a', 'b', 'c'] },
        {
          type: 'cards',
          title: 'Cartes',
          cards: [
            { title: 'X', description: 'x' },
            { title: 'Y', description: 'y' },
          ],
        },
        { type: 'stats', title: 'Stats', stats: [{ value: '42 %', label: 'part' }] },
        { type: 'summary', title: 'Fin', items: ['un'] },
      ],
    })
    expect(deck?.theme).toBe('encre')
    expect(deck?.slides.map((s) => s.layout)).toEqual([
      'title',
      'points',
      'columns',
      'figures',
      'takeaways',
    ])
  })
})

describe('noteToSource', () => {
  it('keeps structure, math and numbered images', () => {
    const src = noteToSource(
      '<h2>Partie 1</h2><p>Texte <span data-type="inline-math" data-latex="a^2+b^2"></span></p>' +
        '<div data-type="math-equation" data-latex="E=mc^2"></div><ul><li>un</li><li>deux</li></ul>' +
        '<img src="/uploads/notes/u/x.png" alt="schéma"><img src="/uploads/notes/u/y.png">',
    )
    expect(src.text).toContain('## Partie 1')
    expect(src.text).toContain('$a^2+b^2$')
    expect(src.text).toContain('$$E=mc^2$$')
    expect(src.text).toContain('- un')
    expect(src.text).toContain('[Image 1: schéma]')
    expect(src.text).toContain('[Image 2]')
    expect(src.images).toHaveLength(2)
  })
})
