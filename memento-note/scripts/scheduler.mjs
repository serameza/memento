// Calls the scheduled routes of the app, every five minutes. Started by docker-entrypoint.sh next to the server.
// worker.ts does the same with a job queue, for servers that run it.

const TICK_MS = 5 * 60 * 1000
const APP_URL = `http://127.0.0.1:${process.env.PORT || 3000}`

/** `every` counts ticks: 12 is an hour, 288 is a day. */
const ROUTES = [
  { path: '/api/cron/agents', every: 1 },
  { path: '/api/cron/demo-accounts', every: 1 },
  { path: '/api/cron/reminders', every: 12 },
  { path: '/api/cron/clusters', every: 72, method: 'GET' },
  { path: '/api/cron/agent-suggestions', every: 72 },
  { path: '/api/cron/gmail', every: 288 },
  { path: '/api/cron/trash-purge', every: 288 },
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function call({ path, method = 'POST' }) {
  try {
    const res = await fetch(APP_URL + path, {
      method,
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    })
    if (!res.ok) console.error('[scheduler]', path, res.status, (await res.text()).slice(0, 200))
  } catch (error) {
    console.error('[scheduler]', path, error.message)
  }
}

await sleep(60_000)
for (let tick = 0; ; tick++) {
  for (const route of ROUTES) {
    if (tick % route.every === 0) await call(route)
  }
  await sleep(TICK_MS)
}
