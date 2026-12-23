import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { memoryEchoService } from '@/lib/ai/services/memory-echo.service'
import { prisma } from '@/lib/prisma'
import { reindexNoteNow } from '@/lib/embeddings'
import { getNoteFeedImage } from '@/lib/note-preview'
import { htmlToBlockText, stripClipFooterFromHtml } from '@/lib/text/plain-text'
import type { Note } from '@/lib/types'
import { isDemoMode } from '@/lib/demo/mode'
import { simulateConnections } from '@/lib/demo/simulated-ai'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'

/**
 * GET /api/ai/echo/connections?noteId={id}&page={page}&limit={limit}
 * Fetch all connections for a specific note
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const isDemo = isDemoMode()
    if (!isDemo && !(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    // Get query parameters
    const { searchParams } = new URL(req.url)
    const noteId = searchParams.get('noteId')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')

    // Validate noteId
    if (!noteId) {
      return NextResponse.json({ error: 'noteId parameter is required' }, { status: 400 })
    }

    // Validate pagination parameters
    if (page < 1 || limit < 1 || limit > 50) {
      return NextResponse.json(
        { error: 'Invalid pagination parameters. page >= 1, limit between 1 and 50' },
        { status: 400 },
      )
    }

    // While a note is being written its embedding lags behind (autosave reindexes after a
    // minute): bring it up to date first, so the connections follow the text as it is now.
    // No provider call when the text has not changed since the last indexing (hash check).
    const current = await prisma.note.findFirst({
      where: { id: noteId, userId: session.user.id },
      select: { title: true, content: true },
    })
    if (!isDemo && current?.content?.trim()) {
      await reindexNoteNow(noteId, current.title, current.content)
    }

    // Get all connections for the note
    const allConnections = isDemo
      ? await simulateConnections(noteId, session.user.id)
      : await memoryEchoService.getConnectionsForNote(noteId, session.user.id)

    // Calculate pagination
    const total = allConnections.length
    const startIndex = (page - 1) * limit
    const endIndex = startIndex + limit
    const paginatedConnections = allConnections.slice(startIndex, endIndex)

    // Notebook and cover image of each related note (inspector thumbnails): one light query.
    const otherIds = paginatedConnections.map((conn) =>
      conn.note1.id === noteId ? conn.note2.id : conn.note1.id,
    )
    const extras =
      otherIds.length > 0
        ? await prisma.note.findMany({
            where: { id: { in: otherIds }, userId: session.user.id },
            select: { id: true, notebookId: true, images: true, content: true },
          })
        : []
    const extraById = new Map(extras.map((n) => [n.id, n]))
    const firstImage = (raw: string | null | undefined): string | null => {
      if (!raw) return null
      try {
        const list = JSON.parse(raw)
        return Array.isArray(list) && typeof list[0] === 'string' ? list[0] : null
      } catch {
        return null
      }
    }

    // Format connections for response
    const connections = paginatedConnections.map((conn) => {
      // Determine which note is the "other" note (not the target note)
      const isNote1Target = conn.note1.id === noteId
      const otherNote = isNote1Target ? conn.note2 : conn.note1
      const extra = extraById.get(otherNote.id)

      return {
        noteId: otherNote.id,
        title: otherNote.title,
        // One line per block (title first, as before): the excerpt keeps headings apart from the text.
        content: extra?.content
          ? [otherNote.title?.trim(), htmlToBlockText(stripClipFooterFromHtml(extra.content))]
              .filter(Boolean)
              .join('\n\n')
          : otherNote.content,
        createdAt: otherNote.createdAt,
        similarity: conn.similarityScore,
        daysApart: conn.daysApart,
        notebookId: extra?.notebookId ?? null,
        // Attached image first, otherwise the first image inside the text (same rule as the lists).
        image:
          firstImage(extra?.images) ??
          (extra
            ? getNoteFeedImage({ images: [], content: extra.content } as unknown as Note)
            : null),
      }
    })

    return NextResponse.json({
      connections,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: endIndex < total,
        hasPrev: page > 1,
      },
    })
  } catch (error) {
    console.error('[/api/ai/echo/connections] error:', error)
    return NextResponse.json({ error: 'Failed to fetch connections' }, { status: 500 })
  }
}
