/**
 * Wraps the models of a provider so that every call records its tokens, whatever the caller:
 * the provider's own methods, `generateText` / `streamText` on `getModel()`, tool loops, embeddings.
 * The factory applies it to every provider it builds, so no call site has to remember it.
 */
import {
  wrapEmbeddingModel,
  wrapLanguageModel,
  type EmbeddingModelMiddleware,
  type LanguageModelMiddleware,
} from 'ai'
import type { AIProvider } from '../types'
import { getAiUsageContext } from './context'
import { recordAiUsage } from './record'

type AiUsageMeta = { lane: string; provider: string; byok?: boolean }

type TokenUsage = {
  inputTokens?: { total?: number; cacheRead?: number }
  outputTokens?: { total?: number }
}

function languageMiddleware(meta: AiUsageMeta): LanguageModelMiddleware {
  const base = (modelId: string) => ({
    lane: meta.lane,
    provider: meta.provider,
    model: modelId,
    kind: 'text' as const,
    byok: meta.byok,
  })
  const tokens = (usage: TokenUsage | undefined) => ({
    inputTokens: usage?.inputTokens?.total,
    cachedInputTokens: usage?.inputTokens?.cacheRead,
    outputTokens: usage?.outputTokens?.total,
  })

  return {
    specificationVersion: 'v3',
    wrapGenerate: async ({ doGenerate, model }) => {
      const started = Date.now()
      try {
        const result = await doGenerate()
        recordAiUsage({
          ...base(model.modelId),
          ...tokens(result.usage),
          durationMs: Date.now() - started,
        })
        return result
      } catch (err) {
        recordAiUsage({ ...base(model.modelId), ok: false, durationMs: Date.now() - started })
        throw err
      }
    },
    wrapStream: async ({ doStream, model }) => {
      const started = Date.now()
      // The stream is read after this function returns, possibly outside the request context.
      const context = getAiUsageContext()
      let result: Awaited<ReturnType<typeof doStream>>
      try {
        result = await doStream()
      } catch (err) {
        recordAiUsage({
          ...base(model.modelId),
          ok: false,
          durationMs: Date.now() - started,
          context,
        })
        throw err
      }
      let usage: TokenUsage | undefined
      let failed = false
      const watch = new TransformStream<unknown, unknown>({
        transform(part, controller) {
          const p = part as { type?: string; usage?: TokenUsage } | null
          if (p?.type === 'finish') usage = p.usage
          if (p?.type === 'error') failed = true
          controller.enqueue(part)
        },
        flush() {
          recordAiUsage({
            ...base(model.modelId),
            ...tokens(usage),
            ok: !failed,
            durationMs: Date.now() - started,
            context,
          })
        },
      })
      return {
        ...result,
        stream: result.stream.pipeThrough(watch as never) as typeof result.stream,
      }
    },
  }
}

function embeddingMiddleware(meta: AiUsageMeta): EmbeddingModelMiddleware {
  return {
    specificationVersion: 'v3',
    wrapEmbed: async ({ doEmbed, model }) => {
      const started = Date.now()
      const base = {
        lane: meta.lane,
        provider: meta.provider,
        model: model.modelId,
        kind: 'embedding' as const,
        byok: meta.byok,
      }
      try {
        const result = await doEmbed()
        recordAiUsage({
          ...base,
          inputTokens: result.usage?.tokens,
          durationMs: Date.now() - started,
        })
        return result
      } catch (err) {
        recordAiUsage({ ...base, ok: false, durationMs: Date.now() - started })
        throw err
      }
    },
  }
}

const isV3 = (model: unknown): boolean =>
  !!model &&
  typeof model === 'object' &&
  (model as { specificationVersion?: string }).specificationVersion === 'v3'

const reportedUnwrapped = new Set<string>()

/** A model that cannot be wrapped would never be recorded: say so once per provider and field. */
function reportUnwrapped(meta: AiUsageMeta, field: string, model: unknown) {
  const key = `${meta.provider}:${field}`
  if (reportedUnwrapped.has(key)) return
  reportedUnwrapped.add(key)
  const version = (model as { specificationVersion?: unknown } | null)?.specificationVersion
  console.error(
    `[ai-usage] ${meta.provider} ${field} is not a v3 model (specificationVersion: ${String(version)}): its calls are not recorded`,
  )
}

/** Returns the same provider, its language and embedding models now recording their usage. */
export function instrumentProvider<T extends AIProvider>(provider: T, meta: AiUsageMeta): T {
  const target = provider as unknown as { model?: unknown; embeddingModel?: unknown }
  try {
    if (isV3(target.model)) {
      target.model = wrapLanguageModel({
        model: target.model as never,
        middleware: languageMiddleware(meta),
      })
    } else if (target.model != null) {
      reportUnwrapped(meta, 'model', target.model)
    }
    if (isV3(target.embeddingModel)) {
      target.embeddingModel = wrapEmbeddingModel({
        model: target.embeddingModel as never,
        middleware: embeddingMiddleware(meta),
      })
    } else if (target.embeddingModel != null) {
      reportUnwrapped(meta, 'embeddingModel', target.embeddingModel)
    }
  } catch (err) {
    console.error('[ai-usage] instrumentation failed:', err instanceof Error ? err.message : err)
  }
  return provider
}
