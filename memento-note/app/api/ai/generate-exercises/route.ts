import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import {
  exerciseGeneratorService,
  renderExercisesNote,
} from '@/lib/ai/services/exercise-generator.service'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { countPlainWords } from '@/lib/text/plain-text'
import { runWithAiUsage } from '@/lib/ai/usage/context'

export const maxDuration = 120

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const userId = session.user.id
  if (!(await hasUserAiConsent())) return aiConsentForbiddenResponse()

  const { noteId, count, language } = await request.json().catch(() => ({}))
  const lang = language === 'fr' ? 'fr' : 'en'
  if (!noteId || typeof noteId !== 'string') {
    return NextResponse.json({ error: 'noteId is required' }, { status: 400 })
  }
  const note = await prisma.note.findFirst({
    where: { id: noteId, userId, trashedAt: null },
    select: { id: true, title: true, content: true, notebookId: true, language: true },
  })
  if (!note) {
    return NextResponse.json({ error: 'Note not found' }, { status: 404 })
  }
  if (countPlainWords(note.content || '') < 40) {
    return NextResponse.json(
      {
        error:
          lang === 'fr'
            ? 'La note est trop courte pour en tirer des exercices (40 mots minimum).'
            : 'The note is too short for exercises (40 words minimum).',
      },
      { status: 422 },
    )
  }

  try {
    const title = note.title?.trim() || (lang === 'fr' ? 'Sans titre' : 'Untitled')
    const exercises = await runWithAiUsage({ userId, feature: 'reformulate' }, () =>
      exerciseGeneratorService.generate(title, note.content || '', {
        count: typeof count === 'number' ? count : 6,
        noteLanguage: note.language,
      }),
    )
    const rendered = renderExercisesNote(
      title,
      exercises,
      note.language === 'fr' || (!note.language && lang === 'fr') ? 'fr' : 'en',
    )
    const created = await prisma.note.create({
      data: {
        title: rendered.title,
        content: rendered.html,
        userId,
        notebookId: note.notebookId,
        type: 'richtext',
        language: note.language,
      },
    })

    void (async () => {
      try {
        const { embeddingService } = await import('@/lib/ai/services/embedding.service')
        const { upsertNoteEmbedding } = await import('@/lib/embeddings')
        const { chunkIndexingService } = await import('@/lib/ai/services/chunk-indexing.service')
        const { embedding } = await embeddingService.generateNoteEmbedding(
          created.title,
          rendered.html,
        )
        await upsertNoteEmbedding(created.id, embedding)
        await chunkIndexingService.indexNote(created.id, created.title, rendered.html)
      } catch {
        // Search indexing catches up later.
      }
    })()

    return NextResponse.json({
      note: { id: created.id, title: created.title },
      count: exercises.length,
      // Kept for older clients that list one note per exercise.
      exercises: [{ id: created.id, title: created.title }],
    })
  } catch (error) {
    console.error('[Exercise Generator] Error:', error)
    return NextResponse.json(
      {
        error:
          lang === 'fr'
            ? 'La génération des exercices a échoué. Réessayez.'
            : 'Exercise generation failed. Please try again.',
      },
      { status: 500 },
    )
  }
}
