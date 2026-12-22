import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { getAISettings } from '@/app/actions/ai-settings'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import {
  generateFlashcardsFromNote,
  type FlashcardStyle,
} from '@/lib/flashcards/generate-flashcards'
import { stripHtmlToText } from '@/lib/flashcards/deck-utils'
import { runWithAiUsage } from '@/lib/ai/usage/context'

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    const userSettings = await getAISettings(session.user.id)
    if (userSettings.paragraphRefactor === false) {
      return NextResponse.json({ error: 'Feature disabled' }, { status: 403 })
    }

    const body = await request.json()
    const noteId = typeof body.noteId === 'string' ? body.noteId : ''
    const count = typeof body.count === 'number' ? body.count : 10
    const styleRaw = typeof body.style === 'string' ? body.style : 'qa'
    const style: FlashcardStyle = ['qa', 'cloze', 'concept'].includes(styleRaw)
      ? (styleRaw as FlashcardStyle)
      : 'qa'

    if (!noteId) {
      return NextResponse.json({ error: 'noteId required' }, { status: 400 })
    }

    const note = await prisma.note.findFirst({
      where: { id: noteId, userId: session.user.id, trashedAt: null },
      select: { id: true, title: true, content: true, language: true },
    })
    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 })
    }

    const textContent = stripHtmlToText(note.content)
    if (textContent.length < 80) {
      return NextResponse.json(
        { error: 'Not enough content to generate flashcards' },
        { status: 400 },
      )
    }

    const cards = await runWithAiUsage({ userId: session.user.id, feature: 'ai_flashcard' }, () =>
      generateFlashcardsFromNote({
        title: note.title || 'Untitled',
        content: note.content,
        count,
        style,
        language: note.language || undefined,
      }),
    )
    if (cards.length === 0) {
      return NextResponse.json({ error: 'Generation failed' }, { status: 502 })
    }

    return NextResponse.json({ cards, noteId: note.id, style })
  } catch (error) {
    console.error('[flashcards/generate]', error)
    const message = error instanceof Error ? error.message : 'Generation failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
