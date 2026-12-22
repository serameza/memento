import { NextRequest, NextResponse } from 'next/server'
import { generateText } from 'ai'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { getChatProvider } from '@/lib/ai/factory'
import { getSystemConfig } from '@/lib/config'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { noteToSource } from '@/lib/ai/note-source'
import { PUBLISH_SUGGEST_SYSTEM, parsePublishSuggestion } from '@/lib/ai/publish-suggest'
import { runWithAiUsage } from '@/lib/ai/usage/context'

const MIN_WORDS = 20

class UnusableAnswerError extends Error {}

/**
 * POST { noteId } → { dek, seoTitle, seoDescription }, in the note's language, written from the note's content.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!(await hasUserAiConsent())) return aiConsentForbiddenResponse()

    const body = await request.json().catch(() => ({}))
    const noteId = typeof body.noteId === 'string' ? body.noteId : ''
    if (!noteId) return NextResponse.json({ error: 'noteId required' }, { status: 400 })

    const note = await prisma.note.findFirst({
      where: { id: noteId, userId: session.user.id, trashedAt: null },
      select: { title: true, content: true },
    })
    if (!note) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const source = noteToSource(note.content || '', { maxChars: 12_000 })
    if (source.wordCount < MIN_WORDS) {
      return NextResponse.json(
        { errorKey: 'ai.wordCountMin', params: { min: MIN_WORDS, current: source.wordCount } },
        { status: 400 },
      )
    }

    const config = await getSystemConfig()
    const provider = getChatProvider(config)
    const prompt = `${note.title?.trim() ? `Title: ${note.title.trim()}\n\n` : ''}${source.text}`

    const suggestion = await runWithAiUsage(
      { userId: session.user.id, feature: 'publish_enhance' },
      async () => {
        const { text } = await generateText({
          model: provider.getModel(),
          system: PUBLISH_SUGGEST_SYSTEM,
          prompt,
          temperature: 0.3,
        })
        const parsed = parsePublishSuggestion(text)
        if (!parsed) throw new UnusableAnswerError()
        return parsed
      },
    )

    return NextResponse.json(suggestion)
  } catch (error: unknown) {
    if (error instanceof UnusableAnswerError) {
      return NextResponse.json({ errorKey: 'ai.genericError' }, { status: 502 })
    }
    const message = error instanceof Error ? error.message : 'Failed to suggest page metadata'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
