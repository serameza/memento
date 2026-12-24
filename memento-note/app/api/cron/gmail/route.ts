import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { gmailScannerService } from '@/lib/integrations/gmail-scanner.service'
import { parseIntegrationMeta } from '@/lib/integrations/integration-tokens'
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

  const connected: typeof users = []
  for (const user of users) {
    const meta = await parseIntegrationMeta(user.userId, user.integrationTokens)
    if (meta.gmailAccessToken && meta.gmailRefreshToken) connected.push(user)
  }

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
