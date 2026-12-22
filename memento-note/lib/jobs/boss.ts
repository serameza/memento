import PgBoss from 'pg-boss'
import { HTTP_CRONS, QUEUES, type AgentRunJob } from './queues'

let bossPromise: Promise<PgBoss> | null = null

/** Prisma URLs may carry `?schema=public`, which the pg driver would send as a runtime setting. */
function databaseUrl(): string {
  const raw = process.env.DATABASE_URL
  if (!raw) throw new Error('DATABASE_URL is not set')
  const url = new URL(raw)
  url.searchParams.delete('schema')
  return url.toString()
}

/** Started pg-boss instance with every queue created (shared by the worker and the web app). */
export function getBoss(): Promise<PgBoss> {
  if (!bossPromise) {
    bossPromise = (async () => {
      const boss = new PgBoss({ connectionString: databaseUrl(), schema: 'pgboss' })
      boss.on('error', (err) => console.error('[jobs] pg-boss error:', err))
      await boss.start()
      for (const name of [...Object.values(QUEUES), ...HTTP_CRONS.map((c) => c.queue)]) {
        await boss.createQueue(name)
      }
      return boss
    })().catch((err) => {
      bossPromise = null
      throw err
    })
  }
  return bossPromise
}

/** True when agent runs go through the background worker instead of the web process. */
export function isBackgroundWorkerEnabled(): boolean {
  return process.env.BACKGROUND_WORKER === 'enabled'
}

/**
 * Queues one agent run. No automatic retry: the executor already marks the run failed, and a
 * second run would call the AI again. The singleton key ignores a duplicate of the same slot.
 */
export async function enqueueAgentRun(job: AgentRunJob): Promise<string | null> {
  const boss = await getBoss()
  return boss.send(QUEUES.agentsRun, job, {
    singletonKey: `${job.agentId}:${job.slot}`,
    retryLimit: 0,
    expireInSeconds: 15 * 60,
  })
}
