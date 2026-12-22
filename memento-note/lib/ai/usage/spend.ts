/**
 * What the AI costs: the recorded calls of a month (`AiUsageEvent`), priced per model.
 *
 * Prices are in US dollars, the currency the providers bill in: per million tokens for text and
 * embeddings, per minute for audio. They come from Admin → AI spend (`AI_MODEL_PRICES`); for
 * OpenRouter models, the public OpenRouter catalogue fills in what the admin left empty. A model
 * without a price is counted in tokens and listed as « price missing », never guessed.
 */
import { prisma } from '@/lib/prisma'
import {
  AI_MODEL_PRICES_KEY,
  costOf,
  parseModelPrices,
  priceKey,
  type ModelPrice,
  type PriceSource,
  type UsageTotals,
} from './prices'

export * from './prices'

// ── OpenRouter public prices (no key needed), kept six hours ──────────────────

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined
}

let openRouterCache: { at: number; prices: Record<string, ModelPrice> } | null = null
const OPENROUTER_TTL_MS = 6 * 60 * 60 * 1000

async function fetchOpenRouterList(url: string): Promise<Record<string, ModelPrice>> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) return {}
  const body = (await res.json()) as {
    data?: Array<{ id?: string; pricing?: Record<string, string> }>
  }
  const out: Record<string, ModelPrice> = {}
  for (const m of body.data ?? []) {
    const input = num(m.pricing?.prompt)
    if (!m.id || input === undefined) continue
    const output = num(m.pricing?.completion)
    const cached = num(m.pricing?.input_cache_read)
    out[m.id] = {
      input: input * 1_000_000,
      output: output === undefined ? undefined : output * 1_000_000,
      cachedInput: cached === undefined ? undefined : cached * 1_000_000,
    }
  }
  return out
}

async function getOpenRouterPrices(): Promise<Record<string, ModelPrice>> {
  if (openRouterCache && Date.now() - openRouterCache.at < OPENROUTER_TTL_MS)
    return openRouterCache.prices
  try {
    const [chat, embeddings] = await Promise.all([
      fetchOpenRouterList('https://openrouter.ai/api/v1/models'),
      fetchOpenRouterList('https://openrouter.ai/api/v1/embeddings/models').catch(() => ({})),
    ])
    const prices = { ...embeddings, ...chat }
    if (Object.keys(prices).length > 0) openRouterCache = { at: Date.now(), prices }
    return prices
  } catch {
    return openRouterCache?.prices ?? {}
  }
}

// ── Monthly report ────────────────────────────────────────────────────────────

export type SpendModelRow = UsageTotals & {
  provider: string
  model: string
  kind: string
  failed: number
  byokCalls: number
  price: ModelPrice | null
  priceSource: PriceSource
  cost: number | null
}

export type SpendFeatureRow = UsageTotals & {
  /** null = calls made outside any named feature (indexing, background work). */
  feature: string | null
  cost: number
  unpricedCalls: number
}

export type SpendUserRow = UsageTotals & {
  userId: string | null
  email: string | null
  cost: number
  unpricedCalls: number
}

export type AiSpendReport = {
  period: string
  periods: string[]
  /** First recorded call ever: nothing is known before it. */
  recordingSince: string | null
  totals: UsageTotals & { cost: number; unpricedCalls: number; failed: number; byokCalls: number }
  models: SpendModelRow[]
  features: SpendFeatureRow[]
  users: SpendUserRow[]
}

const emptyTotals = (): UsageTotals => ({
  calls: 0,
  inputTokens: 0,
  cachedInputTokens: 0,
  outputTokens: 0,
  audioSeconds: 0,
})

function add(target: UsageTotals, row: UsageTotals) {
  target.calls += row.calls
  target.inputTokens += row.inputTokens
  target.cachedInputTokens += row.cachedInputTokens
  target.outputTokens += row.outputTokens
  target.audioSeconds += row.audioSeconds
}

export function isPeriodKey(value: string | undefined | null): value is string {
  return !!value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

function periodBounds(period: string): { from: Date; to: Date } {
  const [y, m] = period.split('-').map(Number)
  return { from: new Date(Date.UTC(y, m - 1, 1)), to: new Date(Date.UTC(y, m, 1)) }
}

export async function computeAiSpend(period: string): Promise<AiSpendReport> {
  const { from, to } = periodBounds(period)
  const inPeriod = { gte: from, lt: to }

  const [groups, first, adminRaw] = await Promise.all([
    prisma.aiUsageEvent.groupBy({
      by: ['userId', 'feature', 'provider', 'model', 'kind', 'byok', 'ok'],
      where: { createdAt: inPeriod },
      _count: { _all: true },
      _sum: { inputTokens: true, cachedInputTokens: true, outputTokens: true, audioSeconds: true },
    }),
    prisma.aiUsageEvent.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    // Read straight from the table: the price just saved must show at once (the config has a cache).
    prisma.systemConfig.findUnique({ where: { key: AI_MODEL_PRICES_KEY } }),
  ])

  const adminPrices = parseModelPrices(adminRaw?.value)
  const needsOpenRouter = groups.some(
    (g) => g.provider === 'openrouter' && !adminPrices[priceKey(g.provider, g.model)],
  )
  const openRouter = needsOpenRouter ? await getOpenRouterPrices() : {}

  const resolvePrice = (
    provider: string,
    model: string,
  ): { price: ModelPrice | null; source: PriceSource } => {
    const admin = adminPrices[priceKey(provider, model)]
    if (admin) return { price: admin, source: 'admin' }
    if (provider === 'openrouter' && openRouter[model])
      return { price: openRouter[model], source: 'openrouter' }
    return { price: null, source: 'none' }
  }

  const models = new Map<string, SpendModelRow>()
  const features = new Map<string | null, SpendFeatureRow>()
  const users = new Map<string | null, SpendUserRow>()
  const totals = { ...emptyTotals(), cost: 0, unpricedCalls: 0, failed: 0, byokCalls: 0 }

  for (const g of groups) {
    const usage: UsageTotals = {
      calls: g._count._all,
      inputTokens: g._sum.inputTokens ?? 0,
      cachedInputTokens: g._sum.cachedInputTokens ?? 0,
      outputTokens: g._sum.outputTokens ?? 0,
      audioSeconds: g._sum.audioSeconds ?? 0,
    }
    const { price, source } = resolvePrice(g.provider, g.model)
    // A failed call returned no tokens: nothing to price, and it is not « unpriced ».
    const cost = g.ok ? costOf(g.kind, usage, price ?? undefined, g.byok) : 0
    const unpriced = cost === null ? usage.calls : 0

    add(totals, usage)
    totals.cost += cost ?? 0
    totals.unpricedCalls += unpriced
    if (!g.ok) totals.failed += usage.calls
    if (g.byok) totals.byokCalls += usage.calls

    const mk = `${g.provider}\u0000${g.model}\u0000${g.kind}`
    let m = models.get(mk)
    if (!m) {
      m = {
        ...emptyTotals(),
        provider: g.provider,
        model: g.model,
        kind: g.kind,
        failed: 0,
        byokCalls: 0,
        price,
        priceSource: source,
        cost: 0,
      }
      models.set(mk, m)
    }
    add(m, usage)
    if (!g.ok) m.failed += usage.calls
    if (g.byok) m.byokCalls += usage.calls
    m.cost = cost === null || m.cost === null ? null : m.cost + cost

    let f = features.get(g.feature)
    if (!f) {
      f = { ...emptyTotals(), feature: g.feature, cost: 0, unpricedCalls: 0 }
      features.set(g.feature, f)
    }
    add(f, usage)
    f.cost += cost ?? 0
    f.unpricedCalls += unpriced

    let u = users.get(g.userId)
    if (!u) {
      u = { ...emptyTotals(), userId: g.userId, email: null, cost: 0, unpricedCalls: 0 }
      users.set(g.userId, u)
    }
    add(u, usage)
    u.cost += cost ?? 0
    u.unpricedCalls += unpriced
  }

  const userIds = [...users.keys()].filter((id): id is string => !!id)
  if (userIds.length > 0) {
    const rows = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, email: true },
    })
    for (const r of rows) {
      const u = users.get(r.id)
      if (!u) continue
      u.email = r.email
    }
  }

  // Months that hold recorded calls, newest first, the current month always offered.
  const periods = new Set<string>([period, new Date().toISOString().slice(0, 7)])
  if (first) {
    const cursor = new Date(
      Date.UTC(first.createdAt.getUTCFullYear(), first.createdAt.getUTCMonth(), 1),
    )
    const now = new Date()
    while (cursor <= now && periods.size < 36) {
      periods.add(cursor.toISOString().slice(0, 7))
      cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    }
  }

  const byCost = <T extends { cost: number | null; calls: number }>(a: T, b: T) =>
    (b.cost ?? 0) - (a.cost ?? 0) || b.calls - a.calls

  return {
    period,
    periods: [...periods].sort().reverse(),
    recordingSince: first?.createdAt.toISOString() ?? null,
    totals,
    models: [...models.values()].sort(byCost),
    features: [...features.values()].sort(byCost),
    users: [...users.values()].sort(byCost).slice(0, 50),
  }
}
