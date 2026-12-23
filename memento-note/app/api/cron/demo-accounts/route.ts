import { NextRequest, NextResponse } from 'next/server'
import { isAuthorizedCronRequest } from '@/lib/cron-auth'
import { purgeExpiredDemoAccounts } from '@/lib/demo/purge'

export const dynamic = 'force-dynamic'

/** POST /api/cron/demo-accounts (Authorization: Bearer CRON_SECRET), every five minutes. */
export async function POST(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    console.error('[CronDemoAccounts] CRON_SECRET env var is required but not set')
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
  }
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const result = await purgeExpiredDemoAccounts()
    return NextResponse.json({ success: result.failed === 0, ...result })
  } catch (error) {
    console.error('[CronDemoAccounts]', error)
    return NextResponse.json({ error: 'Demo purge failed' }, { status: 500 })
  }
}
