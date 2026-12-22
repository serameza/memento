import { describe, it, expect, vi, beforeEach } from 'vitest'

const create = vi.fn((_args: { data: Record<string, unknown> }) => Promise.resolve({}))
vi.mock('@/lib/prisma', () => ({
  prisma: { aiUsageEvent: { create: (a: { data: Record<string, unknown> }) => create(a) } },
}))

import { generateText, streamText, embed } from 'ai'
import { MockLanguageModelV3, MockEmbeddingModelV3, simulateReadableStream } from 'ai/test'
import { instrumentProvider } from '@/lib/ai/usage/instrument'
import { getAiUsageContext, markAiUsage, runWithAiUsage } from '@/lib/ai/usage/context'
import type { AIProvider } from '@/lib/ai/types'

const usage = {
  inputTokens: { total: 120, noCache: 100, cacheRead: 20, cacheWrite: undefined },
  outputTokens: { total: 45, text: 45, reasoning: undefined },
}

function fakeProvider() {
  const provider = {
    model: new MockLanguageModelV3({
      modelId: 'deepseek-flash',
      doGenerate: async () => ({
        content: [{ type: 'text', text: 'ok' }],
        finishReason: { unified: 'stop', raw: undefined },
        usage,
        warnings: [],
      }),
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: 'text-start', id: '1' },
            { type: 'text-delta', id: '1', delta: 'ok' },
            { type: 'text-end', id: '1' },
            { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage },
          ],
        }),
      }),
    } as never),
    embeddingModel: new MockEmbeddingModelV3({
      modelId: 'text-embedding-3-small',
      doEmbed: async () => ({ embeddings: [[0.1, 0.2]], usage: { tokens: 9 }, warnings: [] }),
    } as never),
  }
  return instrumentProvider(provider as unknown as AIProvider, {
    lane: 'chat',
    provider: 'deepseek',
  }) as unknown as typeof provider
}

const lastRow = () => create.mock.calls.at(-1)![0].data

describe('enregistrement des jetons', () => {
  beforeEach(() => create.mockClear())

  it('enregistre les jetons d’un appel texte, avec le compte et la fonction en cours', async () => {
    const p = fakeProvider()
    await runWithAiUsage({ userId: 'u1', feature: 'reformulate' }, () =>
      generateText({ model: p.model, prompt: 'x' }),
    )
    expect(create).toHaveBeenCalledTimes(1)
    expect(lastRow()).toMatchObject({
      userId: 'u1',
      feature: 'reformulate',
      lane: 'chat',
      provider: 'deepseek',
      model: 'deepseek-flash',
      kind: 'text',
      inputTokens: 120,
      cachedInputTokens: 20,
      outputTokens: 45,
      ok: true,
      byok: false,
    })
  })

  it('enregistre un appel en flux à la fin du flux', async () => {
    const p = fakeProvider()
    const result = runWithAiUsage({ userId: 'u2', feature: 'chat' }, () =>
      streamText({ model: p.model, prompt: 'x' }),
    )
    for await (const _ of result.textStream) {
      /* lire jusqu'au bout */
    }
    expect(create).toHaveBeenCalledTimes(1)
    expect(lastRow()).toMatchObject({
      userId: 'u2',
      feature: 'chat',
      kind: 'text',
      inputTokens: 120,
      outputTokens: 45,
    })
  })

  it('enregistre les jetons d’un embedding', async () => {
    const p = fakeProvider()
    await embed({ model: p.embeddingModel, value: 'bonjour' })
    expect(lastRow()).toMatchObject({
      kind: 'embedding',
      model: 'text-embedding-3-small',
      inputTokens: 9,
      outputTokens: 0,
      userId: null,
    })
  })

  it('enregistre aussi un appel qui échoue, sans faire échouer autrement', async () => {
    const provider = instrumentProvider(
      {
        model: new MockLanguageModelV3({
          modelId: 'm',
          doGenerate: async () => {
            throw new Error('boom')
          },
        } as never),
      } as unknown as AIProvider,
      { lane: 'tags', provider: 'openrouter', byok: true },
    ) as unknown as { model: MockLanguageModelV3 }
    await expect(
      generateText({ model: provider.model, prompt: 'x', maxRetries: 0 }),
    ).rejects.toThrow()
    expect(lastRow()).toMatchObject({
      ok: false,
      lane: 'tags',
      provider: 'openrouter',
      byok: true,
      inputTokens: 0,
    })
  })

  it('une panne de la base ne casse pas l’appel', async () => {
    create.mockImplementationOnce(() => Promise.reject(new Error('db down')))
    const p = fakeProvider()
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(generateText({ model: p.model, prompt: 'x' })).resolves.toBeTruthy()
    await new Promise((r) => setTimeout(r, 0))
    err.mockRestore()
  })
})

describe('contexte : qui paie l’appel', () => {
  it('marqué au début d’une réservation, il vaut pour la suite de la requête qui l’appelle', async () => {
    async function reserve(userId: string) {
      markAiUsage({ userId, feature: 'chat' }) // avant tout await, comme reserveAiUsageOrThrow
      await Promise.resolve()
    }
    async function request(userId: string) {
      await Promise.resolve() // la requête a déjà attendu autre chose (auth…)
      await reserve(userId)
      await new Promise((r) => setTimeout(r, 5))
      return getAiUsageContext()
    }
    // Deux requêtes en parallèle ne se mélangent pas.
    const [a, b] = await Promise.all([
      runWithAiUsage({}, () => request('alice')),
      runWithAiUsage({}, () => request('bob')),
    ])
    expect(a).toEqual({ userId: 'alice', feature: 'chat' })
    expect(b).toEqual({ userId: 'bob', feature: 'chat' })
  })
})
