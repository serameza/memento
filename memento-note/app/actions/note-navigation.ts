'use server'

import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import { getNoteDisplayTitle } from '@/lib/note-preview'

/** One note as the navigation needs it: no content, no labels, no images. */
export type NavNote = {
  id: string
  /** Display title (title, else first line of the content); '' when the note is empty. */
  title: string
  notebookId: string | null
  isPinned: boolean
}

/**
 * Every active note of the user (not archived, not in the trash), in the order the notebook
 * views use: pinned first, then manual order, then most recently updated. Feeds the sidebar
 * tree, the “Pinned” section and previous/next in the editor, in one light query instead
 * of one full note list per notebook.
 */
export async function getNoteNavIndex(): Promise<NavNote[]> {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) return []

  const rows = await prisma.note.findMany({
    where: { userId, trashedAt: null, isArchived: false },
    select: { id: true, title: true, type: true, notebookId: true, isPinned: true },
    orderBy: [{ isPinned: 'desc' }, { order: 'asc' }, { updatedAt: 'desc' }],
  })

  // Content is only needed for notes without a title (their first line becomes the title).
  const untitledIds = rows.filter((r) => !r.title?.trim()).map((r) => r.id)
  const contents = new Map<string, string>()
  if (untitledIds.length > 0) {
    const withContent = await prisma.note.findMany({
      where: { id: { in: untitledIds }, userId },
      select: { id: true, content: true },
    })
    for (const n of withContent) contents.set(n.id, n.content ?? '')
  }

  return rows.map((r) => ({
    id: r.id,
    title: getNoteDisplayTitle(
      { title: r.title, type: r.type, content: contents.get(r.id) ?? '' },
      '',
    ),
    notebookId: r.notebookId,
    isPinned: r.isPinned,
  }))
}
