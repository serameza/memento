import { Prisma, type Note } from '@prisma/client'
import prisma from '@/lib/prisma'

/** Where a new entry goes: with the latest ones, otherwise the "Journal" notebook, created if needed. */
async function journalNotebookId(userId: string, name: string): Promise<string> {
  const latest = await prisma.note.findFirst({
    where: { userId, journalDay: { not: null }, trashedAt: null, notebook: { trashedAt: null } },
    orderBy: { createdAt: 'desc' },
    select: { notebookId: true },
  })
  if (latest?.notebookId) return latest.notebookId

  const named = await prisma.notebook.findFirst({
    where: { userId, name, trashedAt: null },
    select: { id: true },
  })
  if (named) return named.id

  const last = await prisma.notebook.findFirst({
    where: { userId, parentId: null },
    orderBy: { order: 'desc' },
    select: { order: true },
  })
  const created = await prisma.notebook.create({
    data: { userId, name, order: (last?.order ?? -1) + 1 },
    select: { id: true },
  })
  return created.id
}

/** The note of a day (`YYYY-MM-DD`), created on first opening. */
export async function openJournalEntry(
  userId: string,
  entry: { day: string; title: string; notebookName: string },
): Promise<{ note: Note; created: boolean }> {
  const where = { userId_journalDay: { userId, journalDay: entry.day } }
  const existing = await prisma.note.findUnique({ where })
  if (existing && !existing.trashedAt) return { note: existing, created: false }
  if (existing) {
    // Thrown away: it stays in the trash as an ordinary note, and the day starts afresh.
    await prisma.note.update({ where: { id: existing.id }, data: { journalDay: null } })
  }

  const notebookId = await journalNotebookId(userId, entry.notebookName)
  try {
    const note = await prisma.note.create({
      data: { userId, title: entry.title, content: '', journalDay: entry.day, notebookId },
    })
    return { note, created: true }
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
      throw error
    }
    // Opened twice at once (double click, two tabs): the other one has just created it.
    return { note: await prisma.note.findUniqueOrThrow({ where }), created: false }
  }
}
