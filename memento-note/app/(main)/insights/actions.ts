'use server'

import { auth } from '@/auth'
import prisma from '@/lib/prisma'

export type InsightsNoteMeta = {
  notebookId: string | null
  notebookName: string | null
  notebookColor: string | null
}

/**
 * Notebook of each clustered note, so the Connexions view can tint thumbnails with the
 * notebook hue and count notebooks per theme. Read-only, scoped to the signed-in user.
 */
export async function getInsightsNoteMeta(
  noteIds: string[],
): Promise<Record<string, InsightsNoteMeta>> {
  const session = await auth()
  if (!session?.user?.id || noteIds.length === 0) return {}
  const rows = await prisma.note.findMany({
    where: { userId: session.user.id, id: { in: noteIds.slice(0, 5000) } },
    select: {
      id: true,
      notebookId: true,
      notebook: { select: { name: true, color: true, trashedAt: true } },
    },
  })
  const out: Record<string, InsightsNoteMeta> = {}
  for (const r of rows) {
    const nb = r.notebook && !r.notebook.trashedAt ? r.notebook : null
    out[r.id] = {
      notebookId: nb ? r.notebookId : null,
      notebookName: nb?.name ?? null,
      notebookColor: nb?.color ?? null,
    }
  }
  return out
}
