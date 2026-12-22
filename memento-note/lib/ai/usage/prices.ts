/**
 * Prices of AI models and the cost of a usage. No server import: shared with the admin screen.
 * Dollars (the currency providers bill in): per million tokens, or per minute for audio.
 */
export const AI_MODEL_PRICES_KEY = 'AI_MODEL_PRICES'

export type ModelPrice = {
  /** $ per million input tokens. */
  input?: number
  /** $ per million input tokens read from the provider cache (defaults to `input`). */
  cachedInput?: number
  /** $ per million output tokens. */
  output?: number
  /** $ per audio minute. */
  minute?: number
}

export type PriceSource = 'admin' | 'openrouter' | 'none'

export const priceKey = (provider: string, model: string) => `${provider}/${model}`

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined
}

export function parseModelPrices(raw: string | null | undefined): Record<string, ModelPrice> {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as Record<string, Record<string, unknown>>
    const out: Record<string, ModelPrice> = {}
    for (const [key, value] of Object.entries(parsed ?? {})) {
      if (!value || typeof value !== 'object') continue
      const price: ModelPrice = {
        input: num(value.input),
        cachedInput: num(value.cachedInput),
        output: num(value.output),
        minute: num(value.minute),
      }
      if (Object.values(price).some((v) => v !== undefined)) out[key] = price
    }
    return out
  } catch {
    return {}
  }
}

export type UsageTotals = {
  calls: number
  inputTokens: number
  cachedInputTokens: number
  outputTokens: number
  audioSeconds: number
}

/** Cost in dollars, or null when the model has no usable price. Calls on a user's own key cost nothing. */
export function costOf(
  kind: string,
  usage: UsageTotals,
  price: ModelPrice | undefined,
  byok = false,
): number | null {
  if (byok) return 0
  if (!price) return null
  if (kind === 'audio') {
    return price.minute === undefined ? null : (usage.audioSeconds / 60) * price.minute
  }
  if (price.input === undefined) return null
  if (kind !== 'embedding' && price.output === undefined && usage.outputTokens > 0) return null
  const fresh = Math.max(0, usage.inputTokens - usage.cachedInputTokens)
  return (
    (fresh * price.input +
      usage.cachedInputTokens * (price.cachedInput ?? price.input) +
      usage.outputTokens * (price.output ?? 0)) /
    1_000_000
  )
}
