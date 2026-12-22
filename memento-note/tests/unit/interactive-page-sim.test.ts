import { describe, expect, test } from 'vitest'
import { parseSimExpr, validateSimExprRefs } from '@/lib/interactive-page/sim-eval'
import { validateInteractivePage } from '@/lib/interactive-page'
import {
  catalogSimMatchesNote,
  gateSection,
  statGrounded,
  sourceNumberSet,
  numbersIn,
} from '@/lib/ai/services/interactive-page-gates'

const ev = (expr: string, env: Record<string, number>) => {
  const p = parseSimExpr(expr)
  if ('message' in p) throw new Error(p.message)
  return p.evaluate(env)
}

describe('generic-formula maths', () => {
  test("Ohm's law and power", () => {
    expect(ev('R*I', { R: 100, I: 0.2 })).toBeCloseTo(20)
    expect(ev('R*I^2', { R: 100, I: 0.2 })).toBeCloseTo(4)
    expect(ev('U*I', { U: 20, I: 0.2 })).toBeCloseTo(4)
  })
  test('series / parallel', () => {
    expect(ev('R1 + R2', { R1: 100, R2: 100 })).toBe(200)
    expect(ev('1/(1/R1 + 1/R2)', { R1: 100, R2: 100 })).toBeCloseTo(50)
    expect(ev('(R1*R2)/(R1+R2)', { R1: 100, R2: 300 })).toBeCloseTo(75)
  })
  test('rejects anything that is not math', () => {
    expect(validateSimExprRefs('process.exit(1)', new Set(['R']))).not.toHaveLength(0)
    expect(validateSimExprRefs('R*Z', new Set(['R']))).not.toHaveLength(0)
  })
  test('a generic simulator block validates', () => {
    const page = {
      schemaVersion: 1,
      id: 'p',
      lang: 'fr',
      hero: { title: 'T' },
      sections: [
        {
          id: 's1',
          title: 'S',
          blocks: [
            {
              type: 'sim',
              sim: {
                simId: 'generic-formula',
                title: 'Ohm',
                params: [
                  {
                    id: 'R',
                    symbol: 'R',
                    label: 'Résistance',
                    min: 10,
                    max: 1000,
                    step: 10,
                    defaultValue: 100,
                    unit: 'Ω',
                  },
                  {
                    id: 'I',
                    symbol: 'I',
                    label: 'Intensité',
                    min: 0,
                    max: 1,
                    step: 0.05,
                    defaultValue: 0.2,
                    unit: 'A',
                  },
                ],
                computed: [
                  { id: 'U', symbol: 'U', label: 'Tension', expr: 'R*I', unit: 'V' },
                  { id: 'P', symbol: 'P', label: 'Puissance', expr: 'U*I', unit: 'W' },
                ],
                visual: { kind: 'gauges' },
              },
            },
          ],
        },
      ],
    }
    expect(validateInteractivePage(page).ok).toBe(true)
  })
})

describe('grounding gates', () => {
  const note =
    'Premier résultat : 85 % de rétention contre 60 % pour 35 personnes. Enquête de 212 réponses. Une pièce de 2 000 W sur 230 V, 0,2 A. Le groupe test et le groupe témoin suivent la formation.'
  test('numbers are read the way they are written', () => {
    expect(numbersIn('2 000 W et 0,2 A')).toEqual([2000, 0.2])
    const nums = sourceNumberSet(note)
    expect(statGrounded('85 %', nums)).toBe(true)
    expect(statGrounded('2 000 W', nums)).toBe(true)
    expect(statGrounded('90 %', nums)).toBe(false)
  })
  test('invented stats are removed from a section', () => {
    const r = gateSection(
      {
        id: 's1',
        title: 'S',
        blocks: [
          {
            type: 'stats',
            items: [
              { value: '85 %', label: 'a' },
              { value: '60 %', label: 'b' },
              { value: '99 %', label: 'inventé' },
            ],
          },
        ],
      },
      note,
    )
    expect(r.issues[0]!.code).toBe('ungrounded_figure')
    expect(r.section.blocks[0]).toMatchObject({ items: [{ value: '85 %' }, { value: '60 %' }] })
  })
  test('a chart with a number that is not in the note is rejected', () => {
    const r = gateSection(
      {
        id: 's1',
        title: 'S',
        blocks: [
          { type: 'chart', payload: { chartType: 'bar', series: [{ id: 'a', values: [85, 61] }] } },
        ],
      },
      note,
    )
    expect(r.issues[0]!.code).toBe('ungrounded_chart')
    expect(r.section.blocks).toHaveLength(0)
  })
  test('the Carnot simulator is never chosen for an Ohm note', () => {
    expect(
      catalogSimMatchesNote('carnot-cycle', 'Loi d’Ohm: U = R × I, résistances en série'),
    ).toBe(false)
    expect(
      catalogSimMatchesNote(
        'carnot-cycle',
        'Le cycle de Carnot et le rendement maximal entre Tc et Th',
      ),
    ).toBe(true)
    const r = gateSection(
      { id: 's1', title: 'S', blocks: [{ type: 'sim', sim: { simId: 'carnot-cycle' } }] },
      'Loi d’Ohm: U = R × I',
    )
    expect(r.issues[0]!.code).toBe('catalog_sim_unrelated')
  })
  test('flashcards that say things the note does not say are pruned', () => {
    const r = gateSection(
      {
        id: 's1',
        title: 'S',
        blocks: [
          {
            type: 'flashcards',
            cards: [
              { front: 'Rétention du groupe test', back: '85 % de rétention' },
              { front: 'Rétention du groupe témoin', back: '60 % de rétention' },
              { front: 'Durée de la formation', back: '85 % de rétention' },
              { front: 'Quelle cause ?', back: 'Les ordinateurs quantiques consomment beaucoup' },
            ],
          },
        ],
      },
      note,
    )
    expect((r.section.blocks[0] as { cards: unknown[] }).cards).toHaveLength(3)
  })
})
