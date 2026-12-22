import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { embeddingService } from '@/lib/ai/services/embedding.service'
import { upsertNoteEmbedding } from '@/lib/embeddings'
import { getDemoNotes } from '@/lib/onboarding/demo-notes'

/** Wraps a promise with a timeout — rejects after `ms` milliseconds. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error(`Operation timed out after ${ms}ms`)), ms),
  )
  return Promise.race([promise, timeout])
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = session.user.id
  let locale = 'en'
  try {
    const body = await req.json().catch(() => ({}))
    if (typeof body?.locale === 'string') locale = body.locale
  } catch {
    /* ignore */
  }

  // Idempotency check — if any demo notes already exist, return them (handles partial creation too)
  const existing = await prisma.note.findMany({
    where: { userId, isDemo: true, trashedAt: null },
    select: { id: true, title: true },
  })
  if (existing.length > 0) {
    return NextResponse.json({
      created: false,
      notes: existing,
      message: 'Demo notes already exist',
    })
  }

  const created = await Promise.all(
    getDemoNotes(locale).map(async (demo) => {
      const note = await prisma.note.create({
        data: {
          userId,
          title: demo.title,
          content: demo.content,
          isMarkdown: true,
          isDemo: true,
          type: 'richtext',
          color: 'default',
        },
      })

      // Indexed before answering, so the search of the next step works at once (6 s at most).
      try {
        const { embedding } = await withTimeout(
          embeddingService.generateNoteEmbedding(demo.title, demo.content),
          6000,
        )
        if (embedding) {
          await withTimeout(upsertNoteEmbedding(note.id, embedding), 3000)
        }
      } catch (e) {
        console.error('[ONBOARDING] Embedding failed for demo note:', note.id, e)
      }
      return { id: note.id, title: note.title }
    }),
  )

  return NextResponse.json({ created: true, notes: created })
}
