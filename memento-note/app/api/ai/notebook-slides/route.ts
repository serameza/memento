import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { DeckGenerationError, generateDeck } from '@/lib/slides/generate'
import { normalizeIntent } from '@/lib/slides/intent'
import { runWithAiUsage } from '@/lib/ai/usage/context'

export const maxDuration = 300

const ERRORS: Record<string, { fr: string; en: string; status: number }> = {
  NO_SOURCE: {
    fr: 'Ce carnet ne contient aucune note.',
    en: 'This notebook has no notes.',
    status: 404,
  },
  SOURCE_TOO_SHORT: {
    fr: 'Le carnet contient trop peu de texte pour une présentation.',
    en: 'The notebook has too little text for a presentation.',
    status: 422,
  },
  EMPTY_DECK: {
    fr: 'Le modèle n’a pas produit de contenu exploitable. Réessayez.',
    en: 'The model did not produce usable content. Try again.',
    status: 502,
  },
}

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!(await hasUserAiConsent())) {
    return aiConsentForbiddenResponse()
  }
  const userId = session.user.id
  const body = await request.json().catch(() => ({}))
  const { notebookId, theme, language } = body as {
    notebookId?: string
    theme?: string
    language?: string
  }
  const lang = language === 'fr' ? 'fr' : 'en'
  if (!notebookId || typeof notebookId !== 'string') {
    return NextResponse.json({ error: 'notebookId is required' }, { status: 400 })
  }
  const noteCount = await prisma.note.count({
    where: { notebookId, userId, isArchived: false, trashedAt: null },
  })
  if (noteCount === 0) {
    return NextResponse.json({ error: ERRORS.NO_SOURCE[lang] }, { status: 404 })
  }
  const intent = normalizeIntent(body)

  try {
    const result = await runWithAiUsage({ userId, feature: 'slide_generate' }, () =>
      generateDeck({ userId, sourceNotebookId: notebookId, theme, intent, uiLang: lang }),
    )
    return NextResponse.json({
      success: true,
      canvasId: result.canvasId,
      slideCount: result.slideCount,
      title: result.title,
      fixes: result.fixes,
    })
  } catch (error: unknown) {
    if (error instanceof DeckGenerationError && ERRORS[error.message]) {
      const e = ERRORS[error.message]!
      return NextResponse.json({ error: e[lang] }, { status: e.status })
    }
    console.error('[NotebookSlides] Error:', error)
    return NextResponse.json(
      {
        error:
          lang === 'fr'
            ? 'La génération a échoué. Réessayez dans un instant.'
            : 'Generation failed. Please try again shortly.',
      },
      { status: 500 },
    )
  }
}
