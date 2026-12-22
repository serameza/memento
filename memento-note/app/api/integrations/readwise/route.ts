/**
 * POST /api/integrations/readwise
 * Syncs Readwise highlights into Memento notes: one note per book or article, listing all its
 * highlights. A `token` in the request body (Readwise API token) is stored for the next syncs.
 */

import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { getServerTranslator } from '@/lib/i18n/server-translator'
import { sanitizeRichHtml } from '@/lib/sanitize-content'

const READWISE_API = 'https://readwise.io/api/v2'

interface ReadwiseHighlight {
  id: number
  text: string
  note: string
  location: number
  book_id: number
  highlighted_at: string | null
  url: string | null
  color: string
}

interface ReadwiseBook {
  id: number
  title: string
  author: string | null
  category: string
  source: string
  num_highlights: number
  last_highlight_at: string | null
  cover_image_url: string | null
  source_url: string | null
}

interface ReadwisePaginatedResponse<T> {
  count: number
  next: string | null
  results: T[]
}

async function fetchAllPages<T>(url: string, token: string): Promise<T[]> {
  const results: T[] = []
  let nextUrl: string | null = url

  while (nextUrl) {
    const res = await fetch(nextUrl, {
      headers: { Authorization: `Token ${token}` },
    })
    if (!res.ok) throw new Error(`Readwise API error: ${res.status}`)
    const data: ReadwisePaginatedResponse<T> = await res.json()
    results.push(...data.results)
    nextUrl = data.next
  }

  return results
}

/** The integration tokens column holds either an object or its JSON text. */
function parseTokens(raw: unknown): Record<string, unknown> {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function buildNoteContent(
  book: ReadwiseBook,
  highlights: ReadwiseHighlight[],
  t: (key: string) => string,
): string {
  const sourceLink = book.source_url
    ? `<p><a href="${book.source_url}">${book.source_url}</a></p>`
    : ''
  const highlightLines = highlights
    .sort((a, b) => a.location - b.location)
    .map((h) => {
      const note = h.note ? `<blockquote>${h.note}</blockquote>` : ''
      return `<li>${h.text}${note}</li>`
    })
    .join('\n')

  const author = book.author
    ? `<p><em>${t('publicArticle.by').replace('{name}', () => String(book.author))}</em></p>`
    : ''
  const count = t('serverMessages.highlightCount').replace('{count}', String(highlights.length))

  // Titles, highlights and links come from a third party.
  return sanitizeRichHtml(`<h1>📚 ${book.title}</h1>
${author}
${sourceLink}
<p><strong>${count}</strong></p>
<ul>
${highlightLines}
</ul>`)
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = session.user.id

  // Retrieve stored Readwise token from UserAISettings metadata
  const aiSettings = await prisma.userAISettings.findUnique({
    where: { userId },
    select: { integrationTokens: true },
  })

  const tokens = parseTokens(aiSettings?.integrationTokens)
  let token = tokens.readwiseToken as string | undefined

  // Allow passing token directly (for test/setup)
  const body = await req.json().catch(() => ({}))
  if (body.token && typeof body.token === 'string') {
    token = body.token
    // Persist token
    await prisma.userAISettings.upsert({
      where: { userId },
      update: {
        integrationTokens: JSON.stringify({ ...tokens, readwiseToken: body.token }),
      },
      create: {
        userId,
        integrationTokens: { readwiseToken: body.token },
      },
    })
  }

  if (!token) {
    return NextResponse.json({ error: 'Readwise token not configured' }, { status: 400 })
  }

  try {
    // Fetch books and highlights
    const [books, highlights] = await Promise.all([
      fetchAllPages<ReadwiseBook>(`${READWISE_API}/books/?page_size=100`, token),
      fetchAllPages<ReadwiseHighlight>(`${READWISE_API}/highlights/?page_size=500`, token),
    ])

    // Group highlights by book
    const byBook = new Map<number, ReadwiseHighlight[]>()
    for (const h of highlights) {
      const arr = byBook.get(h.book_id) ?? []
      arr.push(h)
      byBook.set(h.book_id, arr)
    }

    // Find or create a "Readwise" notebook
    let notebook = await prisma.notebook.findFirst({
      where: { userId, name: 'Readwise' },
    })
    if (!notebook) {
      notebook = await prisma.notebook.create({
        data: { userId, name: 'Readwise', icon: '📚', order: 999 },
      })
    }

    const t = await getServerTranslator()
    let created = 0
    let updated = 0

    for (const book of books) {
      const bookHighlights = byBook.get(book.id) ?? []
      if (bookHighlights.length === 0) continue

      const content = buildNoteContent(book, bookHighlights, t)
      const existing = await prisma.note.findFirst({
        where: { userId, notebookId: notebook.id, title: book.title, trashedAt: null },
      })

      if (existing) {
        await prisma.note.update({
          where: { id: existing.id },
          data: { content, updatedAt: new Date() },
        })
        updated++
      } else {
        await prisma.note.create({
          data: {
            userId,
            notebookId: notebook.id,
            title: book.title,
            content,
            labels: JSON.stringify(['readwise', book.category]),
          },
        })
        created++
      }
    }

    return NextResponse.json({
      success: true,
      created,
      updated,
      notebookId: notebook.id,
      books: books.length,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    console.error('[readwise/sync]', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/**
 * GET /api/integrations/readwise
 * Returns Readwise connection status (token configured or not).
 */
export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const aiSettings = await prisma.userAISettings.findUnique({
    where: { userId: session.user.id },
    select: { integrationTokens: true },
  })

  const connected = !!parseTokens(aiSettings?.integrationTokens).readwiseToken

  return NextResponse.json({ connected })
}

/**
 * DELETE /api/integrations/readwise
 * Removes the stored Readwise token.
 */
export async function DELETE() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = session.user.id
  const aiSettings = await prisma.userAISettings.findUnique({
    where: { userId },
    select: { integrationTokens: true },
  })

  if (aiSettings) {
    const meta = parseTokens(aiSettings.integrationTokens)
    delete meta.readwiseToken
    await prisma.userAISettings.update({
      where: { userId },
      data: { integrationTokens: JSON.stringify(meta) },
    })
  }

  return NextResponse.json({ success: true })
}
