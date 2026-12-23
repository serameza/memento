import { promises as fs } from 'fs'
import path from 'path'
import { deleteAccount } from '@/lib/auth/delete-account'
import prisma from '@/lib/prisma'
import { isDemoMode } from './mode'

/** Accounts erased in one run: the next one, five minutes later, takes the rest. */
const BATCH = 200

/**
 * Erases the demo accounts whose time is up, with everything they hold. Other accounts have no expiry
 * date and are never concerned. Runs on every server, so that a demo that was turned off empties too.
 */
export async function purgeExpiredDemoAccounts(
  now: Date = new Date(),
): Promise<{ deleted: number; failed: number }> {
  const expired = await prisma.user.findMany({
    where: { demoExpiresAt: { not: null, lte: now } },
    select: { id: true },
    orderBy: { demoExpiresAt: 'asc' },
    take: BATCH,
  })

  let deleted = 0
  for (const { id } of expired) {
    try {
      await deleteAccount(id)
      deleted += 1
    } catch (error) {
      console.error('[demo-purge] account not erased:', id, error)
    }
  }

  if (isDemoMode()) {
    await removeOrphanAttachments().catch((error) =>
      console.error('[demo-purge] attachments not cleaned:', error),
    )
  }
  return { deleted, failed: expired.length - deleted }
}

/** Files of notes that visitors erased themselves: the account no longer leads to them. */
async function removeOrphanAttachments(): Promise<void> {
  const root = path.join(process.cwd(), 'data', 'uploads', 'attachments')
  // One folder per note, named after it.
  const noteIds = await fs.readdir(root).catch(() => [] as string[])
  if (noteIds.length === 0) return
  const kept = new Set(
    (await prisma.note.findMany({ where: { id: { in: noteIds } }, select: { id: true } })).map(
      (note) => note.id,
    ),
  )
  for (const id of noteIds) {
    if (!kept.has(id)) await fs.rm(path.join(root, id), { recursive: true, force: true })
  }
}
