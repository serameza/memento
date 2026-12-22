import { NextRequest, NextResponse } from 'next/server'
import { claimDueAgents } from '@/lib/agents/dispatch'
import { isAuthorizedCronRequest } from '@/lib/cron-auth'
import { recordSchedulerTick } from '@/lib/agents/scheduler-status'

export const dynamic = 'force-dynamic'

/**
 * POST /api/cron/agents
 *
 * Finds all enabled, non-manual agents whose nextRun <= now,
 * executes them, and schedules the next run.
 *
 * Optional auth: set CRON_SECRET env var, callers must pass
 * Authorization: Bearer <CRON_SECRET>
 */
export async function POST(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    console.error('[CronAgents] CRON_SECRET env var is required but not set')
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
  }
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    // Without the background worker, this route runs claimed agents in-process (max 5 per tick).
    const { claimed, orphanedRuns, repairedSchedules } = await claimDueAgents(5)
    const results: { id: string; success: boolean; error?: string }[] = []

    for (const run of claimed) {
      try {
        const { executeAgent } = await import('@/lib/ai/services/agent-executor.service')
        const result = await executeAgent(run.agentId, run.userId)
        results.push({ id: run.agentId, success: result.success, error: result.error })
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unknown error'
        console.error(`[CronAgents] Agent ${run.agentId} failed:`, msg)
        results.push({ id: run.agentId, success: false, error: msg })
      }
    }

    await recordSchedulerTick({
      claimed: claimed.length,
      failed: results.filter((r) => !r.success).length,
    })

    return NextResponse.json({
      success: true,
      executed: results.length,
      orphanedRuns,
      repairedSchedules,
      results,
    })
  } catch (error) {
    console.error('[CronAgents] Error:', error)
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 })
  }
}
