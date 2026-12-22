import prisma from '@/lib/prisma'
import { cleanupNoteImages, parseImageUrls } from '@/lib/image-cleanup'

/** How long a note or notebook stays in the trash before it is erased. */
const TRASH_RETENTION_DAYS = 30

/**
 * Day the purge was introduced. Anything already in the trash then counts from this date, so
 * people get a full retention period to restore what they had left there.
 */
export const TRASH_PURGE_START = new Date('2026-11-13T00:00:00Z')

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Anything trashed before this date is to be erased. Null while the grace period is running.
 */
export function trashPurgeCutoff(now: Date = new Date()): Date | null {
  const cutoff = new Date(now.getTime() - TRASH_RETENTION_DAYS * DAY_MS)
  return cutoff.getTime() > TRASH_PURGE_START.getTime() ? cutoff : null
}

/** Permanently erases notes and notebooks that stayed in the trash longer than that. */
export async function purgeExpiredTrash(
  now: Date = new Date(),
): Promise<{ notes: number; notebooks: number }> {
  const cutoff = trashPurgeCutoff(now)
  if (!cutoff) return { notes: 0, notebooks: 0 }

  const expired = await prisma.note.findMany({
    where: { trashedAt: { not: null, lt: cutoff } },
    select: { id: true, userId: true, images: true },
  })

  let notes = 0
  for (const note of expired) {
    // One by one, with the owner in the condition: a note restored in the meantime
    // (trashedAt back to null) is not erased.
    const result = await prisma.note.deleteMany({
      where: { id: note.id, userId: note.userId, trashedAt: { not: null, lt: cutoff } },
    })
    if (result.count === 0) continue
    notes += 1
    const imageUrls = parseImageUrls(note.images)
    if (imageUrls.length > 0 && note.userId) {
      await cleanupNoteImages(note.id, imageUrls, note.userId).catch((err) =>
        console.error('[trash-purge] image cleanup failed:', note.id, err),
      )
    }
  }

  const notebooks = await prisma.notebook.deleteMany({
    where: { trashedAt: { not: null, lt: cutoff } },
  })

  return { notes, notebooks: notebooks.count }
}
