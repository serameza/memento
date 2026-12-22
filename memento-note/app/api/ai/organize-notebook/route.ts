import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { notebookOrganizerService } from '@/lib/ai/services/notebook-organizer.service'
import { syncNoteLabels } from '@/lib/notes/sync-note-labels'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { runWithAiUsage } from '@/lib/ai/usage/context'
import { detectUserLanguage } from '@/lib/i18n/detect-user-language'

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!(await hasUserAiConsent())) return aiConsentForbiddenResponse()

    const { notebookId } = await request.json()
    if (!notebookId) {
      return NextResponse.json({ error: 'notebookId is required' }, { status: 400 })
    }

    const notes = await prisma.note.findMany({
      where: { notebookId, trashedAt: null, userId: session.user.id },
      select: { id: true, title: true, content: true },
      orderBy: { order: 'asc' },
    })

    if (notes.length < 2) {
      return NextResponse.json({ error: 'Need at least 2 notes to organize' }, { status: 400 })
    }

    const notesForAnalysis = notes.map((n) => ({
      id: n.id,
      title: n.title || 'Untitled',
      contentPreview: n.content
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 300),
    }))

    const language = await detectUserLanguage()
    const result = await runWithAiUsage({ userId: session.user.id, feature: 'reformulate' }, () =>
      notebookOrganizerService.analyze(notesForAnalysis, language),
    )

    return NextResponse.json(result)
  } catch (error: unknown) {
    console.error('[Notebook Organizer] Error:', error)
    const message = error instanceof Error ? error.message : 'Failed to organize notebook'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { action, tagName, noteIds } = await request.json()

    if (action === 'apply_tag' && tagName && Array.isArray(noteIds)) {
      // Fetch existing labels for each note, merge with new tag
      let applied = 0
      for (const noteId of noteIds) {
        // Only the caller's own notes (the ids come from the client).
        const note = await prisma.note.findFirst({
          where: { id: String(noteId), userId: session.user.id },
          select: { labels: true, notebookId: true },
        })
        if (!note) continue

        let existingLabels: string[] = []
        try {
          existingLabels = note.labels ? JSON.parse(note.labels) : []
        } catch {
          // unreadable labels: start from an empty list
        }

        if (!existingLabels.includes(tagName)) {
          existingLabels.push(tagName)
        }

        await syncNoteLabels(String(noteId), existingLabels, note.notebookId, session.user.id)
        applied++
      }

      return NextResponse.json({ success: true, applied })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error: any) {
    console.error('[Notebook Organizer PATCH] Error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
