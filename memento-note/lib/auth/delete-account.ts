import { promises as fs } from 'fs'
import path from 'path'
import { prisma } from '@/lib/prisma'
import { redis } from '@/lib/redis'
import { deleteImageFileSafely, parseImageUrls } from '@/lib/image-cleanup'

/**
 * Erases an account and everything it holds: files, Redis keys, rows. Files and Redis keys are best
 * effort; it throws when the rows could not be deleted, and the account is then still there.
 */
export async function deleteAccount(userId: string): Promise<void> {
  // ── Step 1: Delete note image files from disk (best-effort) ───────────────
  try {
    const notesWithImages = await prisma.note.findMany({
      where: { userId, images: { not: null } },
      select: { id: true, images: true },
    })
    await Promise.allSettled(
      notesWithImages.flatMap((note) =>
        parseImageUrls(note.images).map((url) => deleteImageFileSafely(url, note.id, userId)),
      ),
    )
  } catch {
    // Non-blocking
  }

  // ── Step 1b: Remove the user's whole upload folder (orphans, sidecars) ────
  if (/^[A-Za-z0-9_-]+$/.test(userId)) {
    await fs
      .rm(path.join(process.cwd(), 'data', 'uploads', 'notes', userId), {
        recursive: true,
        force: true,
      })
      .catch(() => {})
  }

  // ── Step 2: Delete NoteAttachment files, then their folder, from disk (best-effort) ──
  try {
    const attachments = await prisma.noteAttachment.findMany({
      where: { note: { userId } },
      select: { filePath: true },
    })
    await Promise.allSettled(attachments.map((a) => fs.unlink(a.filePath).catch(() => {})))
    // One folder per note; rmdir refuses a folder that still holds a file.
    const folders = new Set(attachments.map((a) => path.dirname(a.filePath)))
    await Promise.allSettled([...folders].map((folder) => fs.rmdir(folder)))
  } catch {
    // Non-blocking
  }

  // ── Step 3: Delete Redis keys (best-effort) ─────────────────────────
  try {
    // Every key naming the user: link previews, rate limits, caches…
    const pattern = `*${userId}*`
    let cursor = '0'
    do {
      const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', '100')
      cursor = nextCursor
      if (keys.length > 0) {
        await redis.del(...(keys as [string, ...string[]]))
      }
    } while (cursor !== '0')
  } catch {
    // Non-blocking — these keys expire on their own
  }

  // ── Step 4: Rows not linked to User by a cascading relation ───────────────
  const mcpKeys = await prisma.systemConfig.findMany({
    where: { key: { startsWith: 'mcp_key_' }, value: { contains: userId } },
    select: { key: true },
  })
  await prisma.$transaction([
    prisma.auditLog.deleteMany({ where: { userId } }),
    prisma.clusterMember.deleteMany({ where: { userId } }),
    prisma.systemConfig.deleteMany({ where: { key: { in: mcpKeys.map((k) => k.key) } } }),
  ])

  // ── Step 5: Delete User record — cascade handles all DB child records ──────
  await prisma.user.delete({ where: { id: userId } })
}
