import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { notebookSuggestionService } from '@/lib/ai/services/notebook-suggestion.service'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { runWithAiUsage } from '@/lib/ai/usage/context'

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const userId = session.user.id

    if (!(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    const body = await req.json()
    const { noteContent, language = 'en' } = body

    if (!noteContent || typeof noteContent !== 'string') {
      return NextResponse.json({ error: 'noteContent is required' }, { status: 400 })
    }

    const wordCount = noteContent.trim().split(/\s+/).length
    if (wordCount < 20) {
      return NextResponse.json({
        suggestion: null,
        reason: 'content_too_short',
        message: 'Note content too short for meaningful suggestion',
      })
    }

    const suggestedNotebook = await runWithAiUsage({ userId, feature: 'auto_tag' }, () =>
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
