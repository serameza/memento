import { describe, expect, test } from 'vitest'
import {
  finalizeInteractivePage,
  isStepsMisuse,
  stepsToTimeline,
  listRepeats,
} from '@/lib/interactive-page/finalize'
import { validateInteractivePage, type PageSpecV1 } from '@/lib/interactive-page'
import { repairDemoScenes } from '@/lib/interactive-demo/scene-check'
import { resolveInteractiveDemo, type InteractiveDemoV1 } from '@/lib/interactive-demo'
import trainer from '@/lib/interactive-page/fixtures/trainer-page-v0.json'
import physics from '@/lib/interactive-page/fixtures/physics-page-v0.json'

const base = (sections: PageSpecV1['sections'], overview?: PageSpecV1['overview']): PageSpecV1 => ({
  schemaVersion: 1,
  id: 'p',
  lang: 'fr',
  hero: { title: 'T' },
  sections,
  ...(overview ? { overview } : {}),
})
const load = (raw: unknown) => {
  const r = validateInteractivePage(raw)
  if (!r.ok) throw new Error(JSON.stringify(r.issues[0]))
  return r.page
}

describe('steps are for equations only', () => {
  const timeline = {
    type: 'steps' as const,
    steps: [
      { tex: '\\text{Session 1} \;\\rightarrow\; J{=}0' },
      { tex: 'J{=}0 \;\\rightarrow\; J{=}3 : \;\\text{SMS de rappel}' },
      { tex: '\\text{3. Mesurer à trois mois}' },
    ],
  }
  const derivation = {
    type: 'steps' as const,
    steps: [
      { tex: 'U = R \\times I' },
      { tex: 'U = 100 \\times 0{,}2' },
      { tex: 'U = 20\\,\\mathrm{V}' },
    ],
  }
  test('detects misuse', () => {
    expect(isStepsMisuse(timeline)).toBe(true)
    expect(isStepsMisuse(derivation)).toBe(false)
  })
  test('strict validation rejects it, normal validation keeps old pages readable', () => {
    const p = base([{ id: 's1', title: 'S', blocks: [timeline] }])
    expect(validateInteractivePage(p).ok).toBe(true)
    expect(validateInteractivePage(p, { strict: true }).ok).toBe(false)
  })
  test('converted to a timeline with readable text (no TeX)', () => {
    const tl = stepsToTimeline(timeline)!
    expect(tl.type).toBe('timeline')
    expect(tl.items[1]!.title).toContain('SMS de rappel')
    expect(JSON.stringify(tl)).not.toContain('\\text')
    const { page, report } = finalizeInteractivePage(
      base([{ id: 's1', title: 'S', blocks: [timeline, derivation] }]),
    )
    expect(report.stepsConverted).toBe(1)
    expect(page.sections[0]!.blocks.map((b) => b.type)).toEqual(['timeline', 'steps'])
    expect(validateInteractivePage(page, { strict: true }).ok).toBe(true)
  })
  test('the trainer fixture: both fake timelines become timelines', () => {
    const { page } = finalizeInteractivePage(load(trainer))
    const types = page.sections.flatMap((s) => s.blocks.map((b) => b.type))
    expect(types).not.toContain('steps')
    expect(types).toContain('timeline')
  })
  test('the physics fixture keeps its real derivations', () => {
    const { page } = finalizeInteractivePage(load(physics))
    expect(
      page.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'steps').length,
    ).toBeGreaterThan(0)
  })
})

describe('repetition', () => {
  test('a figure appears in one stats block only; a block left with < 2 items is dropped', () => {
    const stats = (items: [string, string][]) => ({
      type: 'stats' as const,
      items: items.map(([value, label]) => ({ value, label })),
    })
    const { page, report } = finalizeInteractivePage(
      base([
        {
          id: 's1',
          title: 'A',
          blocks: [
            stats([
              ['40 %', 'oublient'],
              ['212', 'réponses'],
            ]),
          ],
        },
        {
          id: 's2',
          title: 'B',
          blocks: [
            { type: 'prose', md: 'Texte distinct de la seconde section.' },
            stats([
              ['40 %', 'ne retiennent pas'],
              ['35', 'personnes'],
            ]),
          ],
        },
        {
          id: 's3',
          title: 'C',
          blocks: [
            stats([
              ['40 %', 'encore'],
              ['212', 'toujours'],
            ]),
          ],
        },
      ]),
    )
    expect(report.statsDropped).toBe(3)
    const all = page.sections.flatMap((s) =>
      s.blocks.flatMap((b) => (b.type === 'stats' ? b.items.map((i) => i.value) : [])),
    )
    expect(all).toEqual(['40 %', '212'])
  })
  test('stat cards repeating a chart are dropped', () => {
    const { page } = finalizeInteractivePage(
      base([
        {
          id: 's1',
          title: 'A',
          blocks: [
            {
              type: 'chart',
              payload: {
                chartType: 'bar',
                categories: ['a', 'b'],
                unit: '%',
                series: [{ id: 'x', values: [85, 60] }],
              },
            },
            {
              type: 'stats',
              items: [
                { value: '85 %', label: 'a' },
                { value: '60 %', label: 'b' },
              ],
            },
          ],
        },
      ]),
    )
    expect(page.sections[0]!.blocks.map((b) => b.type)).toEqual(['chart'])
  })
  test('a paragraph that repeats an earlier one is dropped', () => {
    const intro =
      'Une enquête interne de mars auprès de 212 stagiaires montre que 40 % oublient les consignes principales.'
    const { page } = finalizeInteractivePage(
      base([
        { id: 's1', title: 'A', blocks: [{ type: 'prose', md: intro }] },
        {
          id: 's2',
          title: 'B',
          blocks: [
            { type: 'prose', md: intro.replace('montre', 'indique') },
            { type: 'prose', md: 'Trois causes expliquent ce résultat observé sur le terrain.' },
          ],
        },
      ]),
    )
    expect(page.sections[1]!.blocks).toHaveLength(1)
  })
  test('overview cards that restate the section titles are dropped, the lead stays', () => {
    const { page } = finalizeInteractivePage(load(physics))
    expect(page.overview?.cards).toHaveLength(0)
    expect(page.overview?.lead).toBeTruthy()
  })
  test('the same list twice (checklist then table/timeline) is shown once; quizzes are merged', () => {
    const items = [
      'Bloquer deux créneaux par semaine',
      'Confier le suivi des devis',
      'Planifier les trois points',
    ]
    expect(
      listRepeats(
        [
          'Bloquer deux créneaux hebdomadaires',
          'Confier à Antoine le suivi des devis',
          'Planifier les points individuels',
        ],
        items,
      ),
    ).toBe(true)
    const q = (n: number) => ({ q: `Question ${n} ?`, choices: ['a', 'b'], answer: [0] })
    const { page } = finalizeInteractivePage(
      base([
        {
          id: 's1',
          title: 'A',
          blocks: [
            { type: 'quiz', questions: [q(1)] },
            { type: 'checklist', items },
          ],
        },
        {
          id: 's2',
          title: 'B',
          blocks: [
            { type: 'quiz', questions: [q(2), q(3)] },
            { type: 'checklist', items: [...items] },
          ],
        },
      ]),
    )
    const quizzes = page.sections.flatMap((s) => s.blocks.filter((b) => b.type === 'quiz'))
    expect(quizzes).toHaveLength(1)
    expect((quizzes[0] as { questions: unknown[] }).questions).toHaveLength(3)
    expect(
      page.sections.flatMap((s) => s.blocks.filter((b) => b.type === 'checklist')),
    ).toHaveLength(1)
  })
})

describe('scene validation', () => {
  const demo = (over: Partial<InteractiveDemoV1> = {}): InteractiveDemoV1 => ({
    schemaVersion: 1,
    id: 'd',
    lang: 'fr',
    scene: {
      panels: [
        {
          id: 'p',
          type: 'svg-scene',
          payload: {
            nodes: [
              { id: 'a', label: 'Cause' },
              { id: 'b', label: 'Effet' },
              { id: 'c', label: 'Autre' },
            ],
            edges: [
              { id: 'e1', from: 'a', to: 'b' },
              { id: 'e2', from: 'c', to: 'b' },
            ],
          },
        },
      ],
    },
    acts: [
      {
        id: 'a1',
        steps: [
          { id: 'a1.s1', speak: 'La cause.', pointTo: ['a'] },
          { id: 'a1.s2', speak: 'L’effet.', pointTo: ['b'] },
        ],
      },
    ],
    ...over,
  })
  test('revealing an arrow reveals both ends (no arrow into the void)', () => {
    const d = demo({
      acts: [
        {
          id: 'a1',
          steps: [{ id: 'a1.s1', speak: 'Flèche', reveal: [{ ids: ['e1'], scope: 'act' }] }],
        },
      ],
    })
    const st = resolveInteractiveDemo(d).acts[0]!.steps[0]!
    expect(Object.keys(st.revealed).sort()).toEqual(['a', 'b', 'e1'])
  })
  test('an act that stops half drawn is closed with a final reveal-all', () => {
    const d = demo()
    const before = resolveInteractiveDemo(d).acts[0]!.final.revealed
    expect(Object.keys(before)).not.toContain('c')
    const fixed = repairDemoScenes(d)!
    expect(Object.keys(resolveInteractiveDemo(fixed).acts[0]!.final.revealed).sort()).toEqual([
      'a',
      'b',
      'c',
      'e1',
      'e2',
    ])
  })
  test('an unreadable diagram (11 nodes) is dropped', () => {
    const nodes = Array.from({ length: 11 }, (_, i) => ({ id: `n${i}`, label: `N${i}` }))
    const d = demo({ scene: { panels: [{ id: 'p', type: 'svg-scene', payload: { nodes } }] } })
    expect(repairDemoScenes(d)).toBeNull()
  })
  test('the legacy [1,2,3] placeholder demos are dropped when a stored page is read', () => {
    const { page, report } = finalizeInteractivePage(load(trainer))
    expect(report.demosDropped).toBeGreaterThan(0)
    expect(JSON.stringify(page)).not.toContain('"values":[1,2,3]')
  })
})
