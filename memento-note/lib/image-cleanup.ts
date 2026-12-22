/**
 * Image Cleanup Utility
 * Safely deletes orphaned image files from disk.
 * Checks database references before deleting to avoid breaking shared images.
 */

import { promises as fs } from 'fs'
import path from 'path'
import { prisma } from '@/lib/prisma'

const NOTES_UPLOAD_ROOT = path.join(process.cwd(), 'data', 'uploads', 'notes')

/**
 * Resolve an upload URL to its file path, only if it stays inside the notes upload root
 * and belongs to `ownerUserId` (owner folder `/uploads/notes/{userId}/…` or legacy meta sidecar).
 */
export async function resolveOwnedUploadPath(
  imageUrl: string,
  ownerUserId: string,
): Promise<string | null> {
  if (!imageUrl.startsWith('/uploads/notes/')) return null
  const relative = imageUrl.slice('/uploads/notes/'.length).split(/[?#]/)[0]
  const filePath = path.resolve(NOTES_UPLOAD_ROOT, relative)
  if (!filePath.startsWith(NOTES_UPLOAD_ROOT + path.sep)) return null

  const segments = path.relative(NOTES_UPLOAD_ROOT, filePath).split(path.sep)
  if (segments.length >= 2) return segments[0] === ownerUserId ? filePath : null

  try {
    const meta = JSON.parse(await fs.readFile(filePath + '.meta.json', 'utf8'))
    return meta?.userId === ownerUserId ? filePath : null
  } catch {
    return null
  }
}

/**
 * Delete an image file from disk only if it belongs to `ownerUserId` and no other note references it.
 * @param imageUrl - The relative URL path (e.g. "/uploads/notes/{userId}/abc.jpg")
 * @param excludeNoteId - Note ID to exclude from reference check (the note being deleted)
 * @param ownerUserId - Authenticated user; files owned by anyone else are never deleted
 */
export async function deleteImageFileSafely(
  imageUrl: string,
  excludeNoteId: string | undefined,
  ownerUserId: string,
): Promise<void> {
  if (!imageUrl || !ownerUserId) return

  try {
    const filePath = await resolveOwnedUploadPath(imageUrl, ownerUserId)
    if (!filePath) return

    const notes = await prisma.note.findMany({
      where: {
        OR: [{ images: { contains: imageUrl } }, { content: { contains: imageUrl } }],
      },
      select: { id: true },
    })
    const otherRefs = notes.filter((n) => n.id !== excludeNoteId)
    if (otherRefs.length > 0) return // File still referenced elsewhere

    await fs.unlink(filePath)
    // Remove ownership sidecar if present
    try {
      await fs.unlink(filePath + '.meta.json')
    } catch {
      /* no meta */
    }
  } catch {
    // File already gone or unreadable -- silently skip
  }
}

/**
 * Delete all image files associated with a note.
 * Checks that each image is not referenced by any other note before deleting.
 */
export async function cleanupNoteImages(
  noteId: string,
  imageUrls: string[],
  ownerUserId: string,
): Promise<void> {
  for (const url of imageUrls) {
    await deleteImageFileSafely(url, noteId, ownerUserId)
  }
}

/**
 * Parse the images JSON field from a note record.
 */
export function parseImageUrls(imagesJson: string | null): string[] {
  if (!imagesJson) return []
  try {
    const parsed = JSON.parse(imagesJson)
    return Array.isArray(parsed) ? parsed.filter((u: unknown) => typeof u === 'string') : []
  } catch {
    return []
  }
}
