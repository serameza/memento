import prisma from '@/lib/prisma'
import { redis } from '@/lib/redis'

const TICK_KEY = 'scheduler:agents:last-tick'

/** Called by /api/cron/agents on every pass: proves the scheduler is alive. Never throws. */
export async function recordSchedulerTick(info: {
  claimed: number
  failed: number
}): Promise<void> {
  try {
    await redis.set(
      TICK_KEY,
      JSON.stringify({ at: new Date().toISOString(), ...info }),
      'EX',
      7 * 24 * 3600,
    )
  } catch {
    // Redis down: the health check will just show no recent pass.
  }
}

/**
 * What an admin needs to know when « agents don't run »: is the scheduler configured, when did it
 * last pass, and how many enabled agents are overdue (should have run more than 10 minutes ago).
 */
export async function getSchedulerStatus() {
  let lastTick: { at: string; claimed: number; failed: number } | null = null
  try {
    const raw = await redis.get(TICK_KEY)
    lastTick = raw ? JSON.parse(raw) : null
  } catch {
    lastTick = null
  }
  const overdue = await prisma.agent
    .count({
      where: {
        isEnabled: true,
        frequency: { notIn: ['manual', 'one-shot'] },
        nextRun: { lt: new Date(Date.now() - 10 * 60 * 1000) },
      },
    })
    .catch(() => -1)
  const lastTickAgeMin = lastTick
    ? Math.round((Date.now() - new Date(lastTick.at).getTime()) / 60000)
    : null
  const cronSecretConfigured = Boolean(process.env.CRON_SECRET)
  const healthy =
    cronSecretConfigured && lastTickAgeMin !== null && lastTickAgeMin <= 15 && overdue === 0
  return {
    status: healthy ? 'healthy' : 'warning',
    mode: process.env.CRON_SCHEDULER || 'shell',
    cronSecretConfigured,
    lastTick,
    lastTickAgeMin,
    overdueAgents: overdue,
  }
}
