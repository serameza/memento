'use client'

import { useSyncExternalStore } from 'react'
import { createNoteListStore, type StoredNote } from './note-list-store'

/**
 * The notes open in tabs above the editor, in the order of the strip, kept in this browser per
 * account. Every note opened in the full-page editor has its tab; a tab is only a shortcut, so
 * closing it never touches the note.
 */
type NoteTab = StoredNote

/** Past this number, the tab left aside for the longest time gives its place. */
const MAX_TABS = 12

const store = createNoteListStore('memento-note-tabs', MAX_TABS)

/** Previous / next note: the note about to open takes the place of the one on screen. */
let replacement: { from: string; to: string } | null = null

export function openNextNoteInSameTab(from: string, to: string) {
  replacement = { from, to }
}

/** The note was opened in the editor: its tab is added at the end, or reused. */
export function openNoteTab(note: Omit<NoteTab, 'openedAt'>) {
  if (typeof window === 'undefined' || !note.id) return
  const from = replacement?.to === note.id ? replacement.from : null
  replacement = null

  const tab: NoteTab = { ...note, openedAt: Date.now() }
  const tabs = store.read()
  if (tabs.some((existing) => existing.id === note.id)) {
    store.write(tabs.map((existing) => (existing.id === note.id ? tab : existing)))
    return
  }
  if (from && tabs.some((existing) => existing.id === from)) {
    store.write(tabs.map((existing) => (existing.id === from ? tab : existing)))
    return
  }
  const kept = [...tabs]
  while (kept.length >= MAX_TABS) {
    const oldest = kept.reduce((a, b) => (b.openedAt < a.openedAt ? b : a))
    kept.splice(kept.indexOf(oldest), 1)
  }
  store.write([...kept, tab])
}

export const updateNoteTab = store.update

export const closeNoteTab = store.remove

export function closeOtherNoteTabs(id: string) {
  store.write(store.read().filter((tab) => tab.id === id))
}

/** Reorder the strip: put the tab where another one stands. */
export function moveNoteTab(id: string, toIndex: number) {
  const tabs = [...store.read()]
  const from = tabs.findIndex((tab) => tab.id === id)
  if (from === -1 || from === toIndex) return
  const [tab] = tabs.splice(from, 1)
  tabs.splice(toIndex, 0, tab)
  store.write(tabs)
}

/** Open tabs, live (other windows included). */
export function useNoteTabs(): NoteTab[] {
  return useSyncExternalStore(store.subscribe, store.read, store.readOnServer)
}

/** One set per version of the list, shared by every row that asks. */
const idsByList = new WeakMap<NoteTab[], ReadonlySet<string>>()

/** Ids of the notes open in tabs, to mark them in the lists. */
export function useOpenNoteIds(): ReadonlySet<string> {
  const tabs = useNoteTabs()
  let ids = idsByList.get(tabs)
  if (!ids) {
    ids = new Set(tabs.map((tab) => tab.id))
    idsByList.set(tabs, ids)
  }
  return ids
}
