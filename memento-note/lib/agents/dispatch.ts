import { prisma } from '@/lib/prisma'
import { calculateNextRun } from '@/lib/agents/schedule'

const ORPHAN_AFTER_MS = 30 * 60 * 1000

interface ClaimedAgentRun {
  agentId: string
  userId: string
  /** The nextRun value that was claimed: identifies this scheduled occurrence. */
  slot: string
}

/**
 * Prepares one scheduler tick: marks orphaned runs as failed, repairs agents without a
 * nextRun, then claims up to `limit` due agents. Claiming moves nextRun forward atomically
 * (`WHERE nextRun = <old value>`), so overlapping ticks or replicas never run the same slot twice.
 */
export async function claimDueAgents(limit: number): Promise<{
  claimed: ClaimedAgentRun[]
  orphanedRuns: number
  repairedSchedules: number
}> {
  const now = new Date()

  // Runs that never finished (process restart, crash) stay "running" forever otherwise.
  const orphaned = await prisma.agentAction.updateMany({
    where: { status: 'running', createdAt: { lt: new Date(now.getTime() - ORPHAN_AFTER_MS) } },
    data: { status: 'failure', log: 'orphaned: no completion after 30 minutes' },
  })

  // Repair: set nextRun for enabled scheduled agents stuck with null (legacy / toggle bug).
  const unscheduled = await prisma.agent.findMany({
    where: { isEnabled: true, frequency: { notIn: ['manual', 'one-shot'] }, nextRun: null },
    select: { id: true, frequency: true, scheduledTime: true, scheduledDay: true, timezone: true },
    take: 50,
  })
  for (const a of unscheduled) {
    const nextRun = calculateNextRun({
      frequency: a.frequency,
      scheduledTime: a.scheduledTime,
      scheduledDay: a.scheduledDay,
      timezone: a.timezone,
    })
    // If the computed slot is already due, run in this tick
    await prisma.agent.update({
      where: { id: a.id },
      data: { nextRun: !nextRun || nextRun <= now ? now : nextRun },
    })
  }

  const due = await prisma.agent.findMany({
    where: { isEnabled: true, frequency: { notIn: ['manual', 'one-shot'] }, nextRun: { lte: now } },
    select: {
      id: true,
      userId: true,
      frequency: true,
      scheduledTime: true,
      scheduledDay: true,
      timezone: true,
      nextRun: true,
    },
    orderBy: { nextRun: 'asc' },
    take: limit,
  })

  const claimed: ClaimedAgentRun[] = []
  for (const agent of due) {
    const nextRun = calculateNextRun({
      frequency: agent.frequency,
      scheduledTime: agent.scheduledTime,
      scheduledDay: agent.scheduledDay,
      timezone: agent.timezone,
    })
    const result = await prisma.agent.updateMany({
      where: { id: agent.id, nextRun: agent.nextRun },
      data: { nextRun },
    })
    if (result.count === 1) {
      claimed.push({ agentId: agent.id, userId: agent.userId, slot: agent.nextRun!.toISOString() })
    }
  }

  return { claimed, orphanedRuns: orphaned.count, repairedSchedules: unscheduled.length }
}
