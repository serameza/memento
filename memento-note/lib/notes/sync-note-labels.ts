/**
 * Label synchronisation for a note (Note.labels JSON + labelRelations + Label rows).
 * Server-internal: lives outside 'use server' files so it is never exposed as a callable action.
 * Callers must pass the authenticated user's id.
 */
import prisma from '@/lib/prisma'
import { getHashColor } from '@/lib/utils'

/**
 * Upsert Label rows and return their IDs.
 * No orphan cleanup — labels are only deleted via the label management dialog.
 */
async function syncLabels(
  userId: string,
  noteLabels: string[] = [],
  notebookId?: string | null,
): Promise<{ id: string; name: string }[]> {
  try {
    const nbScope = notebookId ?? null

    if (noteLabels.length > 0) {
      // Deduplicate case-insensitively, keep original case
      const seen = new Set<string>()
      const trimmedNames = noteLabels
        .map((name) => name?.trim())
        .filter((n): n is string => Boolean(n))
        .filter((n) => {
          const key = n.toLowerCase()
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })

      // Batch lookup (1 query) then batch insert (1 query) — avoids N+1
      const existingLabels = await prisma.label.findMany({
        where: { userId, notebookId: nbScope, name: { in: trimmedNames, mode: 'insensitive' } },
        select: { name: true },
      })
      const existingLower = new Set(existingLabels.map((l) => l.name.toLowerCase()))
      const toCreate = trimmedNames.filter((n) => !existingLower.has(n.toLowerCase()))
      if (toCreate.length > 0) {
        await prisma.label.createMany({
          data: toCreate.map((name) => ({
            userId,
            name,
            color: getHashColor(name),
            notebookId: nbScope,
          })),
          skipDuplicates: true,
        })
      }

      if (trimmedNames.length === 0) return []
      // Search with original case (case-insensitive on PostgreSQL)
      return prisma.label.findMany({
        where: { userId, notebookId: nbScope, name: { in: trimmedNames, mode: 'insensitive' } },
        select: { id: true, name: true },
      })
    }

    return []
  } catch (error) {
    console.error('Fatal error in syncLabels:', error)
    return []
  }
}

/** Sync both Note.labels (JSON) AND labelRelations for a single note.
 *  Also cleans up orphan labels in the same notebook scope. */
export async function syncNoteLabels(
  noteId: string,
  labelNames: string[],
  notebookId: string | null,
  userId: string,
) {
  const uniqueNames = [...new Set(labelNames.map((n) => n.trim()).filter(Boolean))]
  const labelRows = await syncLabels(userId, uniqueNames, notebookId)
  const labelIds = labelRows.map((l) => l.id)
  await prisma.note.update({
    where: { id: noteId, userId },
    data: {
      labels: uniqueNames.length > 0 ? JSON.stringify(uniqueNames) : null,
      labelRelations: { set: labelIds.map((id) => ({ id })) },
    },
  })

  // Clean up orphan labels: labels in this notebook scope that are no longer
  // referenced by any note (neither via JSON nor via labelRelations)
  if (notebookId !== null) {
    const allLabels = await prisma.label.findMany({
      where: { notebookId, userId },
      select: { id: true, name: true },
    })
    if (allLabels.length > 0) {
      const labelIdsSet = new Set(allLabels.map((l) => l.id))
      // Find notes in this notebook that have any label relation
      const notesWithLabels = await prisma.note.findMany({
        where: {
          notebookId,
          userId,
          labelRelations: { some: { id: { in: Array.from(labelIdsSet) } } },
        },
        select: { labels: true },
      })
      // Collect all label names still in use via JSON
      const namesInUse = new Set<string>()
      for (const n of notesWithLabels) {
        if (n.labels) {
          try {
            const parsed = JSON.parse(n.labels as string)
            if (Array.isArray(parsed)) {
              parsed
                .filter((x: any) => typeof x === 'string')
                .forEach((x: string) => namesInUse.add(x.toLowerCase()))
            }
          } catch {
            // unreadable labels are not counted
          }
        }
      }
      // Delete labels not in use
      const orphans = allLabels.filter((l) => !namesInUse.has(l.name.toLowerCase()))
      if (orphans.length > 0) {
        await prisma.label.deleteMany({
          where: { id: { in: orphans.map((l) => l.id) } },
        })
      }
    }
  }
}
