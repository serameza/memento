import { NextRequest, NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { redis } from '@/lib/redis'
import { deleteImageFileSafely, parseImageUrls } from '@/lib/image-cleanup'

/**
 * DELETE /api/user/account
 * GDPR Right to be Forgotten — hard deletion of the authenticated user and all associated data.
 *
 * Body: { email: string }  (must match session.user.email for confirmation)
 *
 * Deletion sequence:
 * 1. Delete note images and the upload folder from disk (best-effort)
 * 2. Delete attachment files from disk (best-effort)
 * 3. Delete the Redis keys that name the user (best-effort)
 * 4. Delete the rows not linked to User by a cascading relation
 * 5. prisma.user.delete — cascade handles the rest
 */
export async function DELETE(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id || !session.user.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const userId = session.user.id
    const userEmail = session.user.email

    // Verify email confirmation from request body
    let body: { email?: string } = {}
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    if (!body.email || body.email !== userEmail) {
      return NextResponse.json({ error: 'Email mismatch' }, { status: 400 })
    }

    // ── Step 1: Delete note image files from disk (best-effort) ───────────────
    try {
      const notesWithImages = await prisma.note.findMany({
        where: { userId },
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

    // ── Step 2: Delete NoteAttachment files from disk (best-effort) ───────────
    try {
      const attachments = await prisma.noteAttachment.findMany({
        where: { note: { userId } },
        select: { filePath: true },
      })
      await Promise.allSettled(attachments.map((a) => fs.unlink(a.filePath).catch(() => {})))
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

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[DELETE /api/user/account]', error)
    return NextResponse.json({ error: 'Deletion failed' }, { status: 500 })
  }
}
