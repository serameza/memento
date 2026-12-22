import { NextRequest, NextResponse } from 'next/server'
import { isAuthorizedCronRequest } from '@/lib/cron-auth'
import { purgeExpiredTrash } from '@/lib/notes/trash-purge'

export const dynamic = 'force-dynamic'

/** POST /api/cron/trash-purge (Authorization: Bearer CRON_SECRET), once a day. */
export async function POST(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    console.error('[CronTrashPurge] CRON_SECRET env var is required but not set')
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
  }
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const purged = await purgeExpiredTrash()
    return NextResponse.json({ success: true, ...purged })
  } catch (error) {
    console.error('[CronTrashPurge]', error)
    return NextResponse.json({ error: 'Trash purge failed' }, { status: 500 })
  }
}
