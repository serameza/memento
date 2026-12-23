'use client'

import { useSyncExternalStore } from 'react'
import { createNoteListStore, type StoredNote } from './note-list-store'

/**
 * Notes recently opened in the editor, newest first, kept in this browser per account. Read by
 * the sidebar "Recent" section and by the search palette (⌘K) when the query is empty.
 */
type RecentNote = StoredNote

const store = createNoteListStore('memento-recent-notes', 8)

/** The note was opened in the editor: move it (or add it) to the top. */
export function recordRecentNote(note: Omit<RecentNote, 'openedAt'>) {
  if (typeof window === 'undefined' || !note.id) return
  store.write([{ ...note, openedAt: Date.now() }, ...store.read().filter((r) => r.id !== note.id)])
}

export const updateRecentNote = store.update

export const removeRecentNote = store.remove

export function clearRecentNotes() {
  store.write([])
}

/** Recently opened notes, live (other windows included). */
export function useRecentNotes(): RecentNote[] {
  return useSyncExternalStore(store.subscribe, store.read, store.readOnServer)
}
