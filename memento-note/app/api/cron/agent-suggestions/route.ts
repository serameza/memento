import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { agentSuggestionService } from '@/lib/ai/services/agent-suggestion.service'
import { isAuthorizedCronRequest } from '@/lib/cron-auth'

export const dynamic = 'force-dynamic'

function authorizeCron(request: NextRequest): boolean {
  return isAuthorizedCronRequest(request)
}

/**
 * POST /api/cron/agent-suggestions
 * Generates agent suggestions from the existing semantic clusters.
 */
export async function POST(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const users = await prisma.user.findMany({
    where: { noteClusters: { some: {} } },
    select: { id: true },
    take: 30,
  })

  let total = 0
  for (const user of users) {
    try {
      total += await agentSuggestionService.generateForUser(user.id)
    } catch (err) {
      console.error('[CronAgentSuggestions] user', user.id, err)
    }
  }

  return NextResponse.json({ success: true, users: users.length, suggestionsUpserted: total })
}
