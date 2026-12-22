import { headers } from 'next/headers'
import { getClientIp } from '@/lib/audit-log'
import { redis } from '@/lib/redis'

const WINDOW_SECONDS = 60
const MAX_REQUESTS = 20

// Redis holds the counters. When it is slow or down they move to this process's memory, so sign-in
// keeps working and stays limited.
const REDIS_TIMEOUT_MS = 1_000
const REDIS_RETRY_AFTER_MS = 10_000
const MAX_MEMORY_KEYS = 10_000

const memory = new Map<string, { count: number; expiresAt: number }>()
let redisDownUntil = 0

async function withRedis<T>(run: () => Promise<T>, fallback: () => T): Promise<T> {
  if (Date.now() < redisDownUntil) return fallback()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Redis timeout')), REDIS_TIMEOUT_MS)
    })
    return await Promise.race([run(), timeout])
  } catch {
    redisDownUntil = Date.now() + REDIS_RETRY_AFTER_MS
    return fallback()
  } finally {
    clearTimeout(timer)
  }
}

function readMemory(key: string): number {
  const entry = memory.get(key)
  return entry && entry.expiresAt > Date.now() ? entry.count : 0
}

function incrementMemory(key: string, windowSec: number): number {
  const now = Date.now()
  if (memory.size >= MAX_MEMORY_KEYS) {
    for (const [k, entry] of memory) if (entry.expiresAt <= now) memory.delete(k)
    if (memory.size >= MAX_MEMORY_KEYS) memory.clear()
  }
  const count = readMemory(key) + 1
  const expiresAt = count === 1 ? now + windowSec * 1000 : memory.get(key)!.expiresAt
  memory.set(key, { count, expiresAt })
  return count
}

function increment(key: string, windowSec: number): Promise<number> {
  return withRedis(
    async () => {
      const count = await redis.incr(key)
      if (count === 1) await redis.expire(key, windowSec)
      return count
    },
    () => incrementMemory(key, windowSec),
  )
}

export async function rateLimit(
  userId: string,
  feature: string,
  max: number = MAX_REQUESTS,
  windowSec: number = WINDOW_SECONDS,
): Promise<{ allowed: boolean; remaining: number }> {
  const count = await increment(`ratelimit:${feature}:${userId}`, windowSec)
  return { allowed: count <= max, remaining: Math.max(0, max - count) }
}

/** Address of the current visitor, in a server action or a route handler. */
async function currentIp(): Promise<string | undefined> {
  try {
    return getClientIp(new Request('http://localhost', { headers: await headers() }))
  } catch {
    return undefined // outside a request
  }
}

/**
 * Limit for a public form or route, per visitor address: `rateLimitByIp('register', 10, 3600)`.
 * Allowed when the address is unknown: one shared counter would lock everybody out.
 */
export async function rateLimitByIp(
  feature: string,
  max: number = MAX_REQUESTS,
  windowSec: number = WINDOW_SECONDS,
): Promise<{ allowed: boolean; remaining: number }> {
  const ip = await currentIp()
  if (!ip) return { allowed: true, remaining: max }
  return rateLimit(`ip:${ip}`, feature, max, windowSec)
}

// Login throttling: only failed attempts count, a success resets the counters of that account.
// Shared by web and mobile so one cannot be used to bypass the other.
// The strict limit is per account AND address, so a stranger cannot lock somebody out from one
// place; the two others slow down password lists (one address) and distributed guessing (one account).
type LoginCounter = { key: string; max: number; windowSec: number; clearedOnSuccess: boolean }

async function loginCounters(email: string): Promise<LoginCounter[]> {
  const account = email.toLowerCase().trim()
  const ip = await currentIp()
  const counters: LoginCounter[] = [
    {
      key: `ratelimit:login:pair:${account}:${ip ?? 'unknown'}`,
      max: 5,
      windowSec: 300,
      clearedOnSuccess: true,
    },
    { key: `ratelimit:login:account:${account}`, max: 20, windowSec: 900, clearedOnSuccess: true },
  ]
  if (ip)
    counters.push({
      key: `ratelimit:login:ip:${ip}`,
      max: 30,
      windowSec: 900,
      clearedOnSuccess: false,
    })
  return counters
}

export async function isLoginLocked(email: string): Promise<boolean> {
  const counters = await loginCounters(email)
  const counts = await withRedis<(string | number | null)[]>(
    () => redis.mget(counters.map((c) => c.key)),
    () => counters.map((c) => readMemory(c.key)),
  )
  return counters.some((c, i) => Number(counts[i]) >= c.max)
}

export async function recordLoginFailure(email: string): Promise<void> {
  const counters = await loginCounters(email)
  await Promise.all(counters.map((c) => increment(c.key, c.windowSec)))
}

export async function clearLoginFailures(email: string): Promise<void> {
  const keys = (await loginCounters(email)).filter((c) => c.clearedOnSuccess).map((c) => c.key)
  for (const key of keys) memory.delete(key)
  await withRedis(
    () => redis.del(keys),
    () => 0,
  )
}
