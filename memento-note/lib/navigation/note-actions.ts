'use client'

import { togglePin, trashNote, updateNote } from '@/app/actions/notes'
import { emitNoteChange } from '@/lib/note-change-sync'
import type { Note } from '@/lib/types'

/**
 * Note actions available outside the notes list (sidebar, editor header, search): each one
 * calls the server, then broadcasts the real updated note so every open view (notes list,
 * sidebar tree, "Pinned", "Recent", editor) follows. Errors are thrown to the caller,
 * which shows the toast.
 */

/** Move a note to a notebook (null = inbox). Returns the updated note. */
export async function moveNoteToNotebook(noteId: string, notebookId: string | null): Promise<Note> {
  const note = (await updateNote(noteId, { notebookId }, { skipRevalidation: true })) as Note
  emitNoteChange({ type: 'updated', note })
  return note
}

/** Pin or unpin a note (pinned notes come first in their notebook and in "Pinned"). */
export async function setNotePinned(noteId: string, isPinned: boolean): Promise<Note> {
  const note = (await togglePin(noteId, isPinned, { skipRevalidation: true })) as Note
  emitNoteChange({ type: 'updated', note })
  return note
}

/** Put a note in the trash (restorable from the trash). */
export async function moveNoteToTrash(noteId: string, notebookId: string | null): Promise<void> {
  await trashNote(noteId, { skipRevalidation: true })
  emitNoteChange({ type: 'deleted', noteId, notebookId })
}
