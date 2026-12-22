import { describe, expect, it } from 'vitest'
import { describeFix, summarizeFixes, type SlideFix } from '@/lib/slides/fixes'
import { normalizeDeck } from '@/lib/slides/spec'

const ctx = (sourceText: string) => ({
  sourceText,
  images: [],
  theme: 'papier' as const,
  lang: 'fr',
  maxSlides: 10,
})

describe('summarizeFixes', () => {
  it('groups fixes by kind, in display order, with the singular or plural key', () => {
    const fixes: SlideFix[] = [
      { code: 'figures_unverified', slide: 4, count: 2 },
      { code: 'chart_unverified', slide: 2 },
      { code: 'figures_unverified', slide: 6, count: 1 },
      { code: 'chart_unverified', slide: 5 },
      { code: 'slides_over_limit', count: 1 },
    ]
    expect(summarizeFixes(fixes)).toEqual([
      { key: 'slides.fixes.chartUnverifiedMany', count: 2 },
      { key: 'slides.fixes.figuresUnverifiedMany', count: 3 },
      { key: 'slides.fixes.slidesOverLimitOne', count: 1 },
    ])
  })

  it('tells charts dropped for missing values apart from charts with too few values', () => {
    expect(
      summarizeFixes([
        { code: 'chart_unverified', slide: 2 },
        { code: 'chart_too_few', slide: 3 },
      ]),
    ).toEqual([
      { key: 'slides.fixes.chartUnverifiedOne', count: 1 },
      { key: 'slides.fixes.chartTooFewOne', count: 1 },
    ])
  })

  it('leaves out unknown layouts and ignores what it cannot read', () => {
    expect(summarizeFixes([{ code: 'layout_unknown', slide: 2, layout: 'hero' }])).toEqual([])
    expect(summarizeFixes(undefined)).toEqual([])
    expect(summarizeFixes('slide 2: graphique retiré')).toEqual([])
    expect(
      summarizeFixes(['slide 2: graphique retiré', null, { code: 'image_unknown', slide: 2 }]),
    ).toEqual([{ key: 'slides.fixes.imageUnknownOne', count: 1 }])
  })

  it('summarizes what normalizeDeck reports', () => {
    const { fixes } = normalizeDeck(
      {
        title: 'Bilan',
        slides: [
          { layout: 'title', title: 'Bilan' },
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
            layout: 'figures',
            title: 'Chiffres',
            figures: [
              { value: '120', label: 'clients' },
              { value: '77 %', label: 'satisfaction' },
            ],
          },
          { layout: 'quote', quote: 'Le client est roi', source: 'Claire' },
        ],
      },
      ctx('Nous avons 120 clients. Claire veut réduire le délai.'),
    )
    expect(summarizeFixes(fixes)).toEqual([
      { key: 'slides.fixes.chartUnverifiedOne', count: 1 },
      { key: 'slides.fixes.figuresUnverifiedOne', count: 1 },
      { key: 'slides.fixes.quoteUnverifiedOne', count: 1 },
    ])
  })
})

describe('describeFix', () => {
  it('writes the lines of the agent log', () => {
    expect(describeFix({ code: 'chart_unverified', slide: 3 })).toBe(
      'slide 3: chart removed (values not in the note)',
    )
    expect(describeFix({ code: 'figures_unverified', slide: 2, count: 2 })).toBe(
      'slide 2: 2 figure(s) removed, not in the note',
    )
    expect(describeFix({ code: 'slides_over_limit', count: 1 })).toBe('1 extra slide(s) removed')
  })
})
