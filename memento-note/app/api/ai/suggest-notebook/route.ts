import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { notebookSuggestionService } from '@/lib/ai/services/notebook-suggestion.service'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { runWithAiUsage } from '@/lib/ai/usage/context'
import { isDemoMode } from '@/lib/demo/mode'
import { simulateNotebook } from '@/lib/demo/simulated-ai'
import { countPlainWords } from '@/lib/text/plain-text'

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const userId = session.user.id

    const isDemo = isDemoMode()
    if (!isDemo && !(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    const body = await req.json()
    const { noteContent, language = 'en' } = body

    if (!noteContent || typeof noteContent !== 'string') {
      return NextResponse.json({ error: 'noteContent is required' }, { status: 400 })
    }

    if (countPlainWords(noteContent) < 20) {
      return NextResponse.json({
        suggestion: null,
        reason: 'content_too_short',
        message: 'Note content too short for meaningful suggestion',
      })
    }

    const suggestedNotebook = isDemo
      ? await simulateNotebook(noteContent, userId)
      : await runWithAiUsage({ userId, feature: 'auto_tag' }, () =>
          notebookSuggestionService.suggestNotebook(noteContent, userId, language),
        )

    return NextResponse.json({
      suggestion: suggestedNotebook,
      confidence: suggestedNotebook ? 0.8 : 0,
    })
  } catch (error) {
    console.error('[/api/ai/suggest-notebook] Error:', error)
    return NextResponse.json({ error: 'Failed to generate suggestion' }, { status: 500 })
  }
}
