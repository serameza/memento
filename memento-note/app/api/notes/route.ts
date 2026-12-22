import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import { parseNote } from '@/lib/utils'
import { CreateNoteSchema, UpdateNoteSchema, GetNotesQuerySchema } from '@/lib/validators'

/**
 * Note ids matching `search`, most relevant first: every word as a prefix in the accent-folded
 * full-text index (title weighted above body), or as a substring of the title.
 */
async function searchNoteIds(
  userId: string,
  search: string,
  opts: { includeArchived: boolean; notebookId: string | null; limit: number },
): Promise<string[]> {
  const words = search.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  const tsQuery = words
    .slice(0, 8)
    .map((w) => `${w}:*`)
    .join(' & ')
  const titleLike = `%${search.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Note"
    WHERE "userId" = ${userId}
      AND "trashedAt" IS NULL
      AND (${opts.includeArchived} OR "isArchived" = false)
      AND (${opts.notebookId}::text IS NULL OR "notebookId" = ${opts.notebookId})
      AND (
        (${tsQuery} <> '' AND "tsv" @@ to_tsquery('simple', memento_unaccent(${tsQuery})))
        OR memento_unaccent(COALESCE("title", '')) ILIKE memento_unaccent(${titleLike})
      )
    ORDER BY
      CASE WHEN ${tsQuery} <> '' THEN ts_rank("tsv", to_tsquery('simple', memento_unaccent(${tsQuery}))) ELSE 0 END DESC,
      "isPinned" DESC,
      "updatedAt" DESC
    LIMIT ${opts.limit}
  `
  return rows.map((r) => r.id)
}

// GET /api/notes - Get all notes
export async function GET(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const rawQuery = {
      archived: request.nextUrl.searchParams.get('archived') ?? undefined,
      search: request.nextUrl.searchParams.get('search') ?? undefined,
      notebookId: request.nextUrl.searchParams.get('notebookId') ?? undefined,
      limit: request.nextUrl.searchParams.get('limit') ?? undefined,
    }
    const queryResult = GetNotesQuerySchema.safeParse(rawQuery)
    if (!queryResult.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: queryResult.error.flatten() },
        { status: 400 },
      )
    }
    const { archived, search, notebookId, limit } = queryResult.data
    const includeArchived = archived === 'true'

    const where: Prisma.NoteWhereInput = {
      userId: session.user.id,
      trashedAt: null,
    }

    if (!includeArchived) {
      where.isArchived = false
    }

    if (notebookId) {
      where.notebookId = notebookId
    }

    // ?count=1: only the number of notes (onboarding), without loading them.
    if (request.nextUrl.searchParams.get('count') === '1') {
      return NextResponse.json({ success: true, count: await prisma.note.count({ where }) })
    }

    if (search) {
      // Full-text index: ignores accents and markup, matches word prefixes, ranks by relevance.
      const ids = await searchNoteIds(session.user.id, search, {
        includeArchived,
        notebookId: notebookId ?? null,
        limit: limit ?? 200,
      })
      const found = await prisma.note.findMany({ where: { ...where, id: { in: ids } } })
      const byId = new Map(found.map((n) => [n.id, n]))
      return NextResponse.json({
        success: true,
        data: ids
          .map((id) => byId.get(id))
          .filter((n): n is NonNullable<typeof n> => !!n)
          .map(parseNote),
      })
    }

    const notes = await prisma.note.findMany({
      where,
      orderBy: [{ isPinned: 'desc' }, { order: 'asc' }, { updatedAt: 'desc' }],
      ...(limit ? { take: limit } : {}),
    })

    return NextResponse.json({
      success: true,
      data: notes.map(parseNote),
    })
  } catch (error) {
    console.error('Error fetching notes:', error)
    return NextResponse.json({ success: false, error: 'Failed to fetch notes' }, { status: 500 })
  }
}

// POST /api/notes - Create a new note
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const parsed = CreateNoteSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid request body', details: parsed.error.flatten() },
        { status: 400 },
      )
    }
    const { title, content, color, type, checkItems, labels, images } = parsed.data

    const note = await prisma.note.create({
      data: {
        userId: session.user.id,
        title: title ?? null,
        content: content ?? '',
        color: color ?? 'default',
        type: type ?? 'text',
        checkItems: checkItems != null ? JSON.stringify(checkItems) : null,
        labels: labels != null ? JSON.stringify(labels) : null,
        images: images != null ? JSON.stringify(images) : null,
      },
    })

    return NextResponse.json(
      {
        success: true,
        data: parseNote(note),
      },
      { status: 201 },
    )
  } catch (error) {
    console.error('Error creating note:', error)
    return NextResponse.json({ success: false, error: 'Failed to create note' }, { status: 500 })
  }
}

// PUT /api/notes - Update an existing note
export async function PUT(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const parsed = UpdateNoteSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid request body', details: parsed.error.flatten() },
        { status: 400 },
      )
    }
    const { id, title, content, color, type, checkItems, labels, isPinned, isArchived, images } =
      parsed.data

    const updateData: Prisma.NoteUpdateInput = {}

    if (title !== undefined) updateData.title = title
    if (content !== undefined) updateData.content = content
    if (color !== undefined) updateData.color = color
    if (type !== undefined) updateData.type = type
    if (checkItems !== undefined)
      updateData.checkItems = checkItems != null ? JSON.stringify(checkItems) : null
    if (labels !== undefined) updateData.labels = labels != null ? JSON.stringify(labels) : null
    if (isPinned !== undefined) updateData.isPinned = isPinned
    if (isArchived !== undefined) updateData.isArchived = isArchived
    if (images !== undefined) updateData.images = images ?? null

    let note
    try {
      note = await prisma.note.update({
        where: { id, userId: session.user.id },
        data: updateData,
      })
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        return NextResponse.json(
          { success: false, error: 'Note not found or access denied' },
          { status: 404 },
        )
      }
      throw e
    }

    return NextResponse.json({
      success: true,
      data: parseNote(note),
    })
  } catch (error) {
    console.error('Error updating note:', error)
    return NextResponse.json({ success: false, error: 'Failed to update note' }, { status: 500 })
  }
}

// DELETE /api/notes?id=xxx - Delete a note
export async function DELETE(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const searchParams = request.nextUrl.searchParams
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json({ success: false, error: 'Note ID is required' }, { status: 400 })
    }

    try {
      await prisma.note.update({
        where: { id, userId: session.user.id },
        data: { trashedAt: new Date() },
      })
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        return NextResponse.json(
          { success: false, error: 'Note not found or access denied' },
          { status: 404 },
        )
      }
      throw e
    }

    return NextResponse.json({
      success: true,
      message: 'Note moved to trash',
    })
  } catch (error) {
    console.error('Error deleting note:', error)
    return NextResponse.json({ success: false, error: 'Failed to delete note' }, { status: 500 })
  }
}
