import { describe, it, expect, vi, afterEach } from 'vitest'

// A Prisma client generated before the AiUsageEvent table: no `aiUsageEvent` delegate.
vi.mock('@/lib/prisma', () => ({ prisma: {} }))

import { recordAiUsage } from '@/lib/ai/usage/record'
import { instrumentProvider } from '@/lib/ai/usage/instrument'
import type { AIProvider } from '@/lib/ai/types'

describe('un enregistrement impossible se voit dans les journaux', () => {
  afterEach(() => vi.restoreAllMocks())

  it('client Prisma sans la table : une erreur explicite, une seule fois, sans exception', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const row = {
      lane: 'chat',
      provider: 'deepseek',
      model: 'deepseek-flash',
      kind: 'text' as const,
    }
    expect(() => recordAiUsage(row)).not.toThrow()
    expect(() => recordAiUsage(row)).not.toThrow()
    const messages = err.mock.calls.map((c) => String(c[0]))
    expect(messages.filter((m) => m.includes('aiUsageEvent'))).toHaveLength(1)
  })

  it('un modèle qui n’est pas en v3 ne peut pas être suivi : erreur explicite', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const legacy = { specificationVersion: 'v2', modelId: 'old' }
    const provider = { model: legacy, embeddingModel: legacy } as unknown as AIProvider
    const out = instrumentProvider(provider, {
      lane: 'chat',
      provider: 'legacy-test',
    }) as unknown as { model: unknown }
    expect(out.model).toBe(legacy)
    const messages = err.mock.calls.map((c) => String(c[0]))
    expect(messages.some((m) => m.includes('legacy-test model is not a v3 model'))).toBe(true)
    expect(messages.some((m) => m.includes('legacy-test embeddingModel is not a v3 model'))).toBe(
      true,
    )
  })

  it('un fournisseur sans modèle d’embedding (Anthropic) ne déclenche rien', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    instrumentProvider({} as unknown as AIProvider, { lane: 'chat', provider: 'anthropic-test' })
    expect(err).not.toHaveBeenCalled()
  })
})
