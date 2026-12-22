import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { searchOverviewService } from '@/lib/ai/services/search-overview.service'
import { hasPersistedAiConsent, aiConsentForbiddenJson } from '@/lib/consent/server-consent'
import { runWithAiUsage } from '@/lib/ai/usage/context'

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    // Note excerpts go to the AI provider: never without the user's consent.
    if (!(await hasPersistedAiConsent(session.user.id))) return aiConsentForbiddenJson()

    const { query, results, language } = await request.json()
    if (!query?.trim() || !Array.isArray(results)) {
      return NextResponse.json({ error: 'query and results required' }, { status: 400 })
    }

    const overview = await runWithAiUsage(
      { userId: session.user.id, feature: 'semantic_search' },
      () => searchOverviewService.generate(query, results, language),
    )

    return NextResponse.json(overview)
  } catch (error: unknown) {
    console.error('[Search Overview] Error:', error)
    const message = error instanceof Error ? error.message : 'Search overview failed'
    return NextResponse.json(
      { error: message, hasRelevantInfo: false, answer: '' },
      { status: 500 },
    )
  }
}
