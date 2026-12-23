'use server'

import { revalidatePath } from 'next/cache'
import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import { parseNote } from '@/lib/utils'
import { parseImageUrls, cleanupNoteImages, deleteImageFileSafely } from '@/lib/image-cleanup'
import { NOTE_LIST_SELECT } from '@/lib/note-select'

// Soft-delete a note (move to trash)
export async function deleteNote(id: string, options?: { skipRevalidation?: boolean }) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  try {
    await prisma.note.update({
      where: { id, userId: session.user.id },
      data: { trashedAt: new Date() },
    })
    if (!options?.skipRevalidation) {
      revalidatePath('/home')
    }
    return { success: true }
  } catch (error) {
    console.error('Error deleting note:', error)
    throw new Error('Failed to delete note')
  }
}

export async function trashNote(id: string, options?: { skipRevalidation?: boolean }) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  try {
    await prisma.note.update({
      where: { id, userId: session.user.id },
      data: { trashedAt: new Date() },
    })
    if (!options?.skipRevalidation) {
      revalidatePath('/home')
    }
    return { success: true }
  } catch (error) {
    console.error('Error trashing note:', error)
    throw new Error('Failed to trash note')
  }
}

export async function restoreNote(id: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  try {
    await prisma.note.update({
      where: { id, userId: session.user.id },
      data: { trashedAt: null },
    })
    revalidatePath('/home')
    revalidatePath('/trash')
    return { success: true }
  } catch (error) {
    console.error('Error restoring note:', error)
    throw new Error('Failed to restore note')
  }
}

const MAX_BULK_NOTES = 200

function uniqueNoteIds(ids: string[]) {
  return [...new Set(ids.filter((id) => typeof id === 'string' && id.length > 0))].slice(
    0,
    MAX_BULK_NOTES,
  )
}

export async function bulkTrashNotes(ids: string[], options?: { skipRevalidation?: boolean }) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const unique = uniqueNoteIds(ids)
  if (unique.length === 0) return { success: true, count: 0 }

  try {
    const result = await prisma.note.updateMany({
      where: { id: { in: unique }, userId: session.user.id, trashedAt: null },
      data: { trashedAt: new Date() },
    })
    if (!options?.skipRevalidation) {
      revalidatePath('/home')
    }
    return { success: true, count: result.count }
  } catch (error) {
    console.error('Error bulk-trashing notes:', error)
    throw new Error('Failed to trash notes')
  }
}

export async function restoreNotes(ids: string[], options?: { skipRevalidation?: boolean }) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const unique = uniqueNoteIds(ids)
  if (unique.length === 0) return { success: true, count: 0 }

  try {
    const result = await prisma.note.updateMany({
      where: { id: { in: unique }, userId: session.user.id, trashedAt: { not: null } },
      data: { trashedAt: null },
    })
    if (!options?.skipRevalidation) {
      revalidatePath('/home')
      revalidatePath('/trash')
    }
    return { success: true, count: result.count }
  } catch (error) {
    console.error('Error restoring notes:', error)
    throw new Error('Failed to restore notes')
  }
}

export async function getTrashedNotes() {
  const session = await auth()
  if (!session?.user?.id) return []

  try {
    const notes = await prisma.note.findMany({
      where: {
        userId: session.user.id,
        trashedAt: { not: null },
      },
      select: NOTE_LIST_SELECT,
      orderBy: { trashedAt: 'desc' },
    })
    return notes.map(parseNote)
  } catch (error) {
    console.error('Error fetching trashed notes:', error)
    return []
  }
}

export async function permanentDeleteNote(id: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  try {
    const note = await prisma.note.findUnique({
      where: { id, userId: session.user.id },
      select: { images: true },
    })
    const imageUrls = parseImageUrls(note?.images ?? null)

    await prisma.note.delete({ where: { id, userId: session.user.id } })

    if (imageUrls.length > 0) {
      await cleanupNoteImages(id, imageUrls, session.user.id)
    }

    revalidatePath('/trash')
    revalidatePath('/home')
    return { success: true }
  } catch (error) {
    console.error('Error permanently deleting note:', error)
    throw new Error('Failed to permanently delete note')
  }
}

/**
 * Removes a note the user created and left without writing anything (no title, no text, no
 * image or embedded block). Anything with content is kept. Returns whether it was removed.
 */
export async function discardEmptyNote(id: string, automaticTitle = ''): Promise<boolean> {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const note = await prisma.note.findFirst({
    where: { id, userId: session.user.id, trashedAt: null },
    select: { title: true, content: true, images: true, links: true },
  })
  if (!note) return false
  const text = note.content
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim()
  const hasBlocks =
    /<(?:img|iframe|video|audio|hr|table|pre)\b|data-type="(?!taskList|taskItem)/i.test(
      note.content,
    )
  const title = note.title?.trim()
  if ((title && title !== automaticTitle) || text || hasBlocks) return false
  if (parseImageUrls(note.images).length > 0) return false
  if (note.links && note.links !== '[]' && note.links !== 'null') return false

  await prisma.note.delete({ where: { id, userId: session.user.id } })
  return true
}

export async function emptyTrash() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  try {
    const trashedNotes = await prisma.note.findMany({
      where: { userId: session.user.id, trashedAt: { not: null } },
      select: { id: true, images: true },
    })

    await prisma.note.deleteMany({
      where: { userId: session.user.id, trashedAt: { not: null } },
    })

    for (const note of trashedNotes) {
      const imageUrls = parseImageUrls(note.images)
      if (imageUrls.length > 0) {
        await cleanupNoteImages(note.id, imageUrls, session.user.id)
      }
    }

    await prisma.notebook.deleteMany({
      where: { userId: session.user.id, trashedAt: { not: null } },
    })

    revalidatePath('/trash')
    revalidatePath('/home')
    return { success: true }
  } catch (error) {
    console.error('Error emptying trash:', error)
    throw new Error('Failed to empty trash')
  }
}

export async function cleanupOrphanedImages(imageUrls: string[], noteId: string) {
  const session = await auth()
  if (!session?.user?.id) return

  try {
    for (const url of imageUrls) {
      await deleteImageFileSafely(url, noteId, session.user.id)
    }
  } catch {
    // Silent — best-effort cleanup
  }
}

export async function getTrashCount() {
  const session = await auth()
  if (!session?.user?.id) return 0

  try {
    const [noteCount, notebookCount] = await Promise.all([
      prisma.note.count({
        where: { userId: session.user.id, trashedAt: { not: null } },
      }),
      prisma.notebook.count({
        where: { userId: session.user.id, trashedAt: { not: null } },
      }),
    ])
    return noteCount + notebookCount
  } catch {
    return 0
  }
}

export async function getTrashedNotebooks() {
  const session = await auth()
  if (!session?.user?.id) return []

  try {
    return await prisma.notebook.findMany({
      where: { userId: session.user.id, trashedAt: { not: null } },
      include: { _count: { select: { notes: true } } },
      orderBy: { trashedAt: 'desc' },
    })
  } catch (error) {
    console.error('Error fetching trashed notebooks:', error)
    return []
  }
}
