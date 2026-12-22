import { describe, it, expect } from 'vitest'
import { costOf, parseModelPrices, priceKey } from '@/lib/ai/usage/prices'

const usage = (
  o: Partial<{
    calls: number
    inputTokens: number
    cachedInputTokens: number
    outputTokens: number
    audioSeconds: number
  }>,
) => ({
  calls: 1,
  inputTokens: 0,
  cachedInputTokens: 0,
  outputTokens: 0,
  audioSeconds: 0,
  ...o,
})

describe('coût d’un usage IA', () => {
  it('texte : jetons envoyés et reçus au prix par million', () => {
    expect(
      costOf('text', usage({ inputTokens: 1_000_000, outputTokens: 500_000 }), {
        input: 0.3,
        output: 1.2,
      }),
    ).toBeCloseTo(0.9)
  })
  it('les jetons lus en cache prennent leur prix propre, sinon le prix d’entrée', () => {
    const u = usage({ inputTokens: 1_000_000, cachedInputTokens: 400_000 })
    expect(costOf('text', u, { input: 1, cachedInput: 0.1, output: 2 })).toBeCloseTo(0.64)
    expect(costOf('text', u, { input: 1, output: 2 })).toBeCloseTo(1)
  })
  it('embedding : seul le prix d’entrée compte', () => {
    expect(costOf('embedding', usage({ inputTokens: 2_000_000 }), { input: 0.02 })).toBeCloseTo(
      0.04,
    )
  })
  it('audio : prix à la minute', () => {
    expect(costOf('audio', usage({ audioSeconds: 150 }), { minute: 0.006 })).toBeCloseTo(0.015)
  })
  it('sans prix, le coût est inconnu, jamais deviné', () => {
    expect(costOf('text', usage({ inputTokens: 10 }), undefined)).toBeNull()
    expect(costOf('text', usage({ inputTokens: 10, outputTokens: 10 }), { input: 1 })).toBeNull()
    expect(costOf('audio', usage({ audioSeconds: 60 }), { input: 1 })).toBeNull()
  })
  it('avec la clé de l’utilisateur, l’appel ne coûte rien à l’éditeur', () => {
    expect(costOf('text', usage({ inputTokens: 1_000_000 }), undefined, true)).toBe(0)
  })
})

describe('prix saisis dans l’admin', () => {
  it('garde les nombres positifs, accepte la virgule, écarte le reste', () => {
    const prices = parseModelPrices(
      JSON.stringify({
        [priceKey('deepseek', 'deepseek-flash')]: { input: '0,28', output: 1.1 },
        bad: { input: -1, output: 'abc' },
        empty: {},
      }),
    )
    expect(prices).toEqual({
      'deepseek/deepseek-flash': {
        input: 0.28,
        cachedInput: undefined,
        output: 1.1,
        minute: undefined,
      },
    })
  })
  it('un contenu illisible donne une table vide', () => {
    expect(parseModelPrices('not json')).toEqual({})
    expect(parseModelPrices(null)).toEqual({})
  })
})
