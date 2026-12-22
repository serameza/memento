import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { gmailScannerService } from '@/lib/integrations/gmail-scanner.service'
import { isAuthorizedCronRequest } from '@/lib/cron-auth'

export const dynamic = 'force-dynamic'

function authorize(request: NextRequest): boolean {
  return isAuthorizedCronRequest(request)
}

/** POST /api/cron/gmail — scans Gmail for connected users (daily, started by the entrypoint) */
export async function POST(request: NextRequest) {
  if (!authorize(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const users = await prisma.userAISettings.findMany({
    select: { userId: true, integrationTokens: true },
    take: 200,
  })

  const connected = users.filter((u) => {
    if (!u.integrationTokens) return false
    try {
      const meta =
        typeof u.integrationTokens === 'string'
          ? JSON.parse(u.integrationTokens)
          : u.integrationTokens
      return !!(meta?.gmailAccessToken && meta?.gmailRefreshToken)
    } catch {
      return false
    }
  })

  let totalCreated = 0
  for (const row of connected) {
    try {
      const { created } = await gmailScannerService.scanUser(row.userId)
      totalCreated += created
    } catch (err) {
      console.error('[CronGmail]', row.userId, err)
    }
  }

  return NextResponse.json({ success: true, users: connected.length, notesCreated: totalCreated })
}
