'use server'

import { z } from 'zod'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { parseNote } from '@/lib/utils'
import { parseDayKey } from '@/lib/utils/format-localized-date'
import { getNoteFeedImage, getNotePlainExcerpt } from '@/lib/note-preview'
import { openJournalEntry } from '@/lib/journal/open-entry'
import type { Note } from '@/lib/types'
import type { Journal } from '@/lib/journal/types'

const OpenDaySchema = z.object({
  day: z.string().refine((value) => parseDayKey(value) !== null),
  /** Title and notebook of a new entry, in the user's language. */
  title: z.string().trim().min(1).max(120),
  notebookName: z.string().trim().min(1).max(80),
})

/** Opens the journal entry of a day, and creates it the first time. */
export async function openJournalDay(
  input: z.infer<typeof OpenDaySchema>,
): Promise<{ note: Note; created: boolean }> {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')
  const { note, created } = await openJournalEntry(session.user.id, OpenDaySchema.parse(input))
  return { note: parseNote(note), created }
}

/** Every day written, and the `count` latest entries. */
export async function getJournal(count: number): Promise<Journal> {
  const session = await auth()
  if (!session?.user?.id) return { days: [], entries: [] }
  const where = { userId: session.user.id, journalDay: { not: null }, trashedAt: null }

  const [days, rows] = await Promise.all([
    prisma.note.findMany({
      where,
      select: { journalDay: true },
      orderBy: { journalDay: 'desc' },
    }),
    prisma.note.findMany({
      where,
      orderBy: { journalDay: 'desc' },
      take: z.number().int().min(1).max(5000).parse(count),
    }),
  ])

  return {
    days: days.flatMap(({ journalDay }) => journalDay ?? []),
    entries: rows.flatMap((row) => {
      if (!row.journalDay) return []
      const note = parseNote(row)
      return {
        id: row.id,
        day: row.journalDay,
        title: row.title,
        excerpt: getNotePlainExcerpt(note),
        image: getNoteFeedImage(note),
      }
    }),
  }
}
