'use client'

import { useSyncExternalStore } from 'react'

/**
 * Notes recently opened in the editor, newest first, kept in this browser (localStorage) per
 * account. Read by the sidebar "Recent" section and by the search palette (⌘K) when the query
 * is empty. Nothing is sent to the server.
 */
type RecentNote = {
  id: string
  title: string
  notebookId: string | null
  openedAt: number
}

const MAX_RECENT = 8
const CHANGE_EVENT = 'memento-recent-notes-changed'
const KEY_PREFIX = 'memento-recent-notes:v1:'
const EMPTY: RecentNote[] = []

let owner = 'anonymous'
let cache: { key: string; raw: string | null; value: RecentNote[] } | null = null

/** Called once by the app shell with the signed-in user's id, so accounts don't share history. */
export function setRecentNotesOwner(userId: string | null | undefined) {
  const next = userId || 'anonymous'
  if (next === owner) return
  owner = next
  cache = null
  notify()
}

function storageKey() {
  return KEY_PREFIX + owner
}

function notify() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT))
}

function read(): RecentNote[] {
  if (typeof window === 'undefined') return EMPTY
  const key = storageKey()
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(key)
  } catch {
    return EMPTY
  }
  // Same snapshot object while the stored value is unchanged (useSyncExternalStore needs it).
  if (cache && cache.key === key && cache.raw === raw) return cache.value
  let value: RecentNote[] = EMPTY
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        value = parsed
          .filter((r) => r && typeof r.id === 'string')
          .map((r) => ({
            id: r.id,
            title: typeof r.title === 'string' ? r.title : '',
            notebookId: typeof r.notebookId === 'string' ? r.notebookId : null,
            openedAt: typeof r.openedAt === 'number' ? r.openedAt : 0,
          }))
          .slice(0, MAX_RECENT)
      }
    } catch {
      value = EMPTY
    }
  }
  cache = { key, raw, value }
  return value
}

function write(list: RecentNote[]) {
  try {
    window.localStorage.setItem(storageKey(), JSON.stringify(list.slice(0, MAX_RECENT)))
  } catch {
    // Storage full or disabled: the history is a convenience, never an error.
  }
  notify()
}

/** The note was opened in the editor: move it (or add it) to the top. */
export function recordRecentNote(note: { id: string; title: string; notebookId: string | null }) {
  if (typeof window === 'undefined' || !note.id) return
  const rest = read().filter((r) => r.id !== note.id)
  write([
    { id: note.id, title: note.title, notebookId: note.notebookId, openedAt: Date.now() },
    ...rest,
  ])
}

/** Title or notebook changed: update the entry in place, without moving it. */
export function updateRecentNote(
  id: string,
  patch: Partial<Pick<RecentNote, 'title' | 'notebookId'>>,
) {
  const list = read()
  const i = list.findIndex((r) => r.id === id)
  if (i === -1) return
  const cur = list[i]
  const next = { ...cur, ...patch }
  if (next.title === cur.title && next.notebookId === cur.notebookId) return
  const copy = list.slice()
  copy[i] = next
  write(copy)
}

export function removeRecentNote(id: string) {
  const list = read()
  if (!list.some((r) => r.id === id)) return
  write(list.filter((r) => r.id !== id))
}

export function clearRecentNotes() {
  write([])
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === storageKey()) onChange()
  }
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onStorage)
  }
}

/** Recently opened notes, live (other tabs included). Empty during server rendering. */
export function useRecentNotes(): RecentNote[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY)
}
