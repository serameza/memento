/**
 * One row per call to an AI model, with the tokens the provider reports. Never the prompt or the
 * answer. Recording must not slow down or break the feature: it is not awaited and never throws.
 */
import { prisma } from '@/lib/prisma'
import { getAiUsageContext, type AiUsageContext } from './context'

type AiUsageKind = 'text' | 'embedding' | 'audio'

type AiUsageRecord = {
  lane: string
  provider: string
  model: string
  kind: AiUsageKind
  inputTokens?: number | null
  cachedInputTokens?: number | null
  outputTokens?: number | null
  audioSeconds?: number | null
  byok?: boolean
  ok?: boolean
  durationMs?: number | null
  /** Context captured earlier (a stream ends long after the call started). */
  context?: AiUsageContext
}

const count = (n: number | null | undefined) =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0

let missingModelReported = false

export function recordAiUsage(record: AiUsageRecord): void {
  try {
    const context = record.context ?? getAiUsageContext()
    // A Prisma client generated before the AiUsageEvent table has no `aiUsageEvent`: say it
    // (once per process) instead of losing every row in silence.
    if (!prisma.aiUsageEvent) {
      if (!missingModelReported) {
        missingModelReported = true
        console.error(
          '[ai-usage] Prisma client has no aiUsageEvent model (run `prisma generate`): AI usage is not recorded',
        )
      }
      return
    }
    const write = prisma.aiUsageEvent.create({
      data: {
        userId: context.userId || null,
        feature: context.feature || null,
        lane: record.lane,
        provider: record.provider,
        model: record.model,
        kind: record.kind,
        inputTokens: count(record.inputTokens),
        cachedInputTokens: count(record.cachedInputTokens),
        outputTokens: count(record.outputTokens),
        audioSeconds: count(record.audioSeconds),
        byok: record.byok === true,
        ok: record.ok !== false,
        durationMs: record.durationMs == null ? null : count(record.durationMs),
      },
    })
    if (write && typeof write.catch === 'function') {
      write.catch((err: unknown) => {
        console.error('[ai-usage] write failed:', err instanceof Error ? err.message : err)
      })
    }
  } catch (err) {
    console.error('[ai-usage] record failed:', err instanceof Error ? err.message : err)
  }
}
