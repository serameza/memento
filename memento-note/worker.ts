/**
 * Background worker: scheduled jobs and agent runs, outside the web process.
 * Start: npm run worker (same image and environment as the web app).
 * Replaces the shell scheduler of docker-entrypoint.sh (set CRON_SCHEDULER=worker on the web service).
 */
import { getBoss, enqueueAgentRun } from '@/lib/jobs/boss'
import { HTTP_CRONS, QUEUES, type AgentRunJob } from '@/lib/jobs/queues'
import { claimDueAgents } from '@/lib/agents/dispatch'

const APP_URL = (process.env.APP_INTERNAL_URL || 'http://localhost:3000').replace(/\/$/, '')
/** Agent runs processed in parallel by this worker. */
const AGENT_CONCURRENCY = Math.max(1, Number(process.env.AGENT_CONCURRENCY || 2))

async function callCronRoute(path: string, method: string): Promise<void> {
  const secret = process.env.CRON_SECRET
  if (!secret) throw new Error('CRON_SECRET is not set')
  const res = await fetch(`${APP_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(10 * 60 * 1000),
  })
  const body = (await res.text()).slice(0, 200)
  console.log(`[worker] ${path} -> ${res.status} ${body}`)
  if (res.status >= 500) throw new Error(`${path} returned ${res.status}`)
}

async function main() {
  const boss = await getBoss()

  // Every minute: claim due agents and queue their runs.
  await boss.schedule(QUEUES.agentsDispatch, '* * * * *')
  await boss.work(QUEUES.agentsDispatch, async () => {
    const { claimed, orphanedRuns, repairedSchedules } = await claimDueAgents(50)
    for (const run of claimed) await enqueueAgentRun(run)
    if (claimed.length || orphanedRuns || repairedSchedules) {
      console.log(
        `[worker] dispatch: ${claimed.length} queued, ${orphanedRuns} orphaned, ${repairedSchedules} repaired`,
      )
    }
  })

  // Agent runs, executed here rather than inside a web request.
  for (let i = 0; i < AGENT_CONCURRENCY; i++) {
    await boss.work<AgentRunJob>(QUEUES.agentsRun, { batchSize: 1 }, async ([job]) => {
      const { executeAgent } = await import('@/lib/ai/services/agent-executor.service')
      const result = await executeAgent(job.data.agentId, job.data.userId)
      console.log(
        `[worker] agent ${job.data.agentId} (${job.data.slot}): ${result.success ? 'ok' : result.error}`,
      )
    })
  }

  for (const cron of HTTP_CRONS) {
    await boss.schedule(cron.queue, cron.cron)
    await boss.work(cron.queue, async () => callCronRoute(cron.path, cron.method))
  }

  console.log(
    `[worker] started: ${HTTP_CRONS.length + 1} schedules, ${AGENT_CONCURRENCY} agent slots, app ${APP_URL}`,
  )

  const shutdown = async (signal: string) => {
    console.log(`[worker] ${signal}: finishing active jobs…`)
    await boss.stop({ graceful: true, timeout: 60_000 })
    process.exit(0)
  }
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
  process.on('SIGINT', () => void shutdown('SIGINT'))
}

main().catch((err) => {
  console.error('[worker] fatal:', err)
  process.exit(1)
})
