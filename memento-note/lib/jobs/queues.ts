/** Background job queues (pg-boss, stored in the `pgboss` schema of the main database). */
export const QUEUES = {
  agentsDispatch: 'agents.dispatch',
  agentsRun: 'agents.run',
} as const

/**
 * Existing cron routes run by the worker on a schedule (same cadence as the former shell loop).
 * Each one is its own queue so pg-boss guarantees a single schedule across replicas.
 */
export const HTTP_CRONS = [
  { queue: 'cron.reminders', cron: '0 * * * *', path: '/api/cron/reminders', method: 'POST' },
  { queue: 'cron.clusters', cron: '15 */6 * * *', path: '/api/cron/clusters', method: 'GET' },
  // Suggestions are read from the themes: once after each calculation.
  {
    queue: 'cron.agent-suggestions',
    cron: '45 */6 * * *',
    path: '/api/cron/agent-suggestions',
    method: 'POST',
  },
  { queue: 'cron.gmail', cron: '0 3 * * *', path: '/api/cron/gmail', method: 'POST' },
  { queue: 'cron.trash-purge', cron: '30 3 * * *', path: '/api/cron/trash-purge', method: 'POST' },
  {
    queue: 'cron.demo-accounts',
    cron: '*/5 * * * *',
    path: '/api/cron/demo-accounts',
    method: 'POST',
  },
] as const

export interface AgentRunJob {
  agentId: string
  userId: string
  /** Claimed scheduled occurrence, or 'manual:<timestamp>' */
  slot: string
}
