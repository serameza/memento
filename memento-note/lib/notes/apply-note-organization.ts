/**
 * Moves a note and/or changes its labels and title on behalf of the user (batch organize,
 * agent proposals). Server-internal: callers pass the authenticated user's id.
 * Every check is scoped to that user, labels follow the note into its notebook, and a
 * history snapshot is taken first so the change can be undone.
 */
import prisma from '@/lib/prisma'
import { syncNoteLabels } from '@/lib/notes/sync-note-labels'
import { createNoteHistorySnapshot } from '@/lib/note-history'

function parseLabels(raw: string | null): string[] {
  if (!raw) return []
  try {
    const value = JSON.parse(raw) as unknown
    return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export async function applyNoteOrganization(params: {
  userId: string
  noteId: string
  /** Target notebook (must belong to the user); undefined keeps the current one. */
  notebookId?: string | null
  /** Labels added to the note's existing ones. */
  addLabels?: string[]
  title?: string
  reason: string
}): Promise<boolean> {
  const { userId, noteId } = params
  const note = await prisma.note.findFirst({
    where: { id: noteId, userId, trashedAt: null },
    select: { notebookId: true, labels: true, title: true },
  })
  if (!note) return false

  let notebookId = note.notebookId
  if (params.notebookId !== undefined) {
    if (params.notebookId) {
      const owned = await prisma.notebook.findFirst({
        where: { id: params.notebookId, userId, trashedAt: null },
        select: { id: true },
      })
      if (!owned) return false
    }
    notebookId = params.notebookId
  }

  const labels = parseLabels(note.labels)
  const known = new Set(labels.map((l) => l.toLowerCase()))
  // Reuse the spelling of labels that already exist in the target notebook ("recette", not "Recette").
  const scopeLabels = params.addLabels?.length
    ? new Map(
        (
          await prisma.label.findMany({ where: { userId, notebookId }, select: { name: true } })
        ).map((l) => [l.name.toLowerCase(), l.name]),
      )
    : new Map<string, string>()
  for (const label of params.addLabels ?? []) {
    const trimmed = label.trim()
    const name = scopeLabels.get(trimmed.toLowerCase()) ?? trimmed
    if (name && !known.has(name.toLowerCase())) {
      labels.push(name)
      known.add(name.toLowerCase())
    }
  }
  const title = params.title?.trim() || undefined
  const moved = notebookId !== note.notebookId
  const relabelled = labels.length !== parseLabels(note.labels).length
  if (!moved && !relabelled && (!title || title === note.title)) return true

  await createNoteHistorySnapshot({ noteId, userId, reason: params.reason })
  await prisma.note.update({
    where: { id: noteId },
    data: { notebookId, ...(title ? { title } : {}) },
  })
  if (moved || relabelled) await syncNoteLabels(noteId, labels, notebookId, userId)
  return true
}
