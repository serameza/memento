import { describe, expect, test } from 'vitest'
import {
  normalizeInteractiveDemoCandidate,
  normalizeChartPayload,
} from '@/lib/interactive-demo/normalize'
import {
  normalizeInteractivePageCandidate,
  collapseDoubleBackslashes,
} from '@/lib/interactive-page/normalize'
import { validateInteractivePage, pageSpecV1Schema } from '@/lib/interactive-page'
import { parseLooseNumber } from '@/lib/interactive-demo/loose-number'
import trainer from '@/lib/interactive-page/fixtures/trainer-page-v0.json'

const walk = (v: unknown, fn: (x: unknown) => void) => {
  fn(v)
  if (Array.isArray(v)) v.forEach((x) => walk(x, fn))
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => walk(x, fn))
}

describe('normalize never invents data', () => {
  test('parseLooseNumber reads what people write', () => {
    expect(parseLooseNumber('40 %')).toEqual({ value: 40, unit: '%' })
    expect(parseLooseNumber('0,2 A')).toEqual({ value: 0.2, unit: 'A' })
    expect(parseLooseNumber('1 250')).toEqual({ value: 1250 })
    expect(parseLooseNumber('beaucoup')).toBeNull()
  })

  test('chart given as "40 %" strings keeps the real numbers, categories and unit', () => {
    const chart = normalizeChartPayload(
      {},
      {
        chartType: 'bar',
        categories: ['Avant', 'Après'],
        series: [{ id: 'ret', label: 'Rétention', values: ['40 %', '60 %'] }],
      },
    )
    expect(chart).toMatchObject({
      unit: '%',
      categories: ['Avant', 'Après'],
      series: [{ values: [40, 60] }],
    })
  })

  test('chart given as [{label,value}] is read, not replaced', () => {
    const chart = normalizeChartPayload(
      {},
      {
        data: [
          { label: 'Test', value: '85 %' },
          { label: 'Témoin', value: '60 %' },
        ],
      },
    )
    expect(chart).toMatchObject({
      categories: ['Test', 'Témoin'],
      series: [{ values: [85, 60] }],
      unit: '%',
    })
  })

  test('an unusable chart is dropped, never replaced by [1, 2, 3]', () => {
    expect(normalizeChartPayload({}, { series: [{ id: 'a', values: ['n/a', 'peu'] }] })).toBeNull()
    expect(normalizeChartPayload({}, { series: [{ id: 'a', values: [] }] })).toBeNull()
    expect(normalizeChartPayload({}, { series: [{ id: 'a', values: [5] }] })).toBeNull() // one value is not a chart
  })

  test('a demo whose only panel is an unusable chart disappears entirely', () => {
    const demo = normalizeInteractiveDemoCandidate({
      id: 'demo.x',
      scene: {
        panels: [
          {
            id: 'p',
            type: 'chart',
            payload: { chartType: 'bar', series: [{ id: 's1', values: ['?'] }] },
          },
        ],
      },
      acts: [{ id: 'a1', steps: [{ id: 'a1.s1', speak: 'Le graphique montre 40 % et 60 %.' }] }],
    })
    expect(demo).toBeNull()
  })

  test('no stock narration: a step without speak is dropped, an act without steps too', () => {
    const demo = normalizeInteractiveDemoCandidate({
      id: 'demo.x',
      scene: {
        panels: [
          {
            id: 'p',
            type: 'chart',
            payload: { chartType: 'bar', series: [{ id: 's1', values: [40, 60] }] },
          },
        ],
      },
      acts: [
        { id: 'a1', steps: [{ id: 'a1.s1' }] },
        { id: 'a2', steps: [{ id: 'a2.s1', speak: 'Deux valeurs.' }] },
      ],
    }) as { acts: { id: string; steps: { speak: string }[] }[] }
    expect(demo.acts).toHaveLength(1)
    expect(demo.acts[0]!.steps[0]!.speak).toBe('Deux valeurs.')
    expect(JSON.stringify(demo)).not.toMatch(/Regardons|point clé|Concept|Idée|Détail|Introduction/)
  })

  test('heatmap is never padded with zeros', () => {
    const demo = normalizeInteractiveDemoCandidate({
      id: 'd',
      scene: { panels: [{ id: 'h', type: 'heatmap', payload: { values: [[1, 2], [3]] } }] },
      acts: [{ steps: [{ speak: 'x' }] }],
    })
    expect(demo).toBeNull()
  })

  test('page: no padded overview cards, no filler section, no placeholder callout title', () => {
    const page = normalizeInteractivePageCandidate({
      hero: { title: 'T' },
      overview: { lead: 'Lead', cards: [{ badge: 'A', title: 'Un', body: 'x' }] },
      sections: [
        {
          title: 'Vide',
          blocks: [{ type: 'chart', payload: { series: [{ id: 'a', values: ['?'] }] } }],
        },
        {
          title: 'Plein',
          blocks: [
            { type: 'callout', kind: 'tip', md: 'Texte' },
            {
              type: 'stats',
              items: [
                { value: '1', label: 'a' },
                { value: '', label: '—' },
              ],
            },
          ],
        },
      ],
    })!
    expect((page.overview as { cards: unknown[] }).cards).toEqual([])
    const secs = page.sections as { title: string; blocks: { type: string; title?: string }[] }[]
    expect(secs.map((s) => s.title)).toEqual(['Plein'])
    expect(secs[0]!.blocks.map((b) => b.type)).toEqual(['callout'])
    expect(secs[0]!.blocks[0]!.title).toBeUndefined()
  })

  test('double-escaped LaTeX is collapsed', () => {
    expect(collapseDoubleBackslashes('$R = 100\\\\,\\\\Omega$')).toBe('$R = 100\\,\\Omega$')
  })
})

describe('regression fixture (first-version trainer page)', () => {
  test('the fake [1,2,3] charts of the stored page are recognised', () => {
    const fakes: unknown[] = []
    walk(trainer, (x) => {
      const o = x as { type?: string; payload?: { series?: { values: number[] }[] } }
      if (o && o.type === 'chart' && o.payload?.series?.[0]?.values.join() === '1,2,3')
        fakes.push(x)
    })
    expect(fakes.length).toBeGreaterThan(0) // the bug is in the fixture…
  })
})

describe('learning blocks schema', () => {
  const page = (block: unknown) => ({
    schemaVersion: 1,
    id: 'p',
    lang: 'fr',
    hero: { title: 'T' },
    sections: [{ id: 's1', title: 'S', blocks: [block] }],
  })
  const ok = (b: unknown) => validateInteractivePage(page(b)).ok
  test('quiz', () => {
    expect(
      ok({
        type: 'quiz',
        questions: [{ q: 'Q ?', choices: ['a', 'b', 'c'], answer: [1], explanation: 'e' }],
      }),
    ).toBe(true)
    expect(ok({ type: 'quiz', questions: [{ q: 'Q ?', choices: ['a', 'b'], answer: [2] }] })).toBe(
      false,
    ) // out of range
    expect(
      ok({ type: 'quiz', questions: [{ q: 'Q ?', choices: ['a', 'b'], answer: [0, 1] }] }),
    ).toBe(false) // all correct
    expect(ok({ type: 'quiz', questions: [{ q: 'Q ?', choices: ['a', 'a'], answer: [0] }] })).toBe(
      false,
    ) // duplicates
    expect(
      ok({ type: 'quiz', questions: [{ q: 'Q ?', choices: ['a', 'b', 'c'], answer: [0, 2] }] }),
    ).toBe(true) // multiple
  })
  test('flashcards need 3+ cards', () => {
    const c = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ front: `f${i}`, back: `b${i}` }))
    expect(ok({ type: 'flashcards', cards: c(3) })).toBe(true)
    expect(ok({ type: 'flashcards', cards: c(2) })).toBe(false)
  })
  test('exercise needs a solution, checklist 2+ items, timeline 2+ items', () => {
    expect(ok({ type: 'exercise', statement: 's', solution: 'x' })).toBe(true)
    expect(ok({ type: 'exercise', statement: 's' })).toBe(false)
    expect(ok({ type: 'checklist', items: ['a', 'b'] })).toBe(true)
    expect(ok({ type: 'checklist', items: ['a'] })).toBe(false)
    expect(ok({ type: 'timeline', items: [{ title: 'a' }, { when: 'J+3', title: 'b' }] })).toBe(
      true,
    )
  })
  test('model shapes are repaired: options/correct letter, term/definition', () => {
    const n = normalizeInteractivePageCandidate({
      hero: { title: 'T' },
      sections: [
        {
          title: 'S',
          blocks: [
            {
              type: 'qcm',
              questions: [{ question: 'Q ?', options: ['x', 'y', 'z'], correct: 'B' }],
            },
            {
              type: 'flashcards',
              cards: [
                { term: 'a', definition: 'A' },
                { term: 'b', definition: 'B' },
                { term: 'c', definition: 'C' },
              ],
            },
          ],
        },
      ],
    })!
    const r = pageSpecV1Schema.safeParse(n)
    expect(r.success).toBe(true)
    expect((n.sections as { blocks: { answer?: number[] }[] }[])[0]!.blocks[0]).toMatchObject({
      type: 'quiz',
      questions: [{ answer: [1] }],
    })
  })
})
