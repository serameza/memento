'use client'

/**
 * A short list of notes kept in this browser (localStorage), one per account: the "Recent"
 * history and the open tabs. Nothing is sent to the server.
 */
export type StoredNote = {
  id: string
  title: string
  notebookId: string | null
  openedAt: number
}

const EMPTY: StoredNote[] = []

let owner = 'anonymous'
const ownerListeners = new Set<() => void>()

/** Called once by the app shell with the signed-in user's id, so accounts don't share lists. */
export function setNoteListsOwner(userId: string | null | undefined) {
  const next = userId || 'anonymous'
  if (next === owner) return
  owner = next
  ownerListeners.forEach((notify) => notify())
}

function parse(raw: string | null, max: number): StoredNote[] {
  if (!raw) return EMPTY
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return EMPTY
    return parsed
      .filter((r) => r && typeof r.id === 'string')
      .map((r) => ({
        id: r.id,
        title: typeof r.title === 'string' ? r.title : '',
        notebookId: typeof r.notebookId === 'string' ? r.notebookId : null,
        openedAt: typeof r.openedAt === 'number' ? r.openedAt : 0,
      }))
      .slice(0, max)
  } catch {
    return EMPTY
  }
}

/** `name` is the localStorage key (the account id is added) and the change event's name. */
export function createNoteListStore(name: string, max: number) {
  const changeEvent = `${name}-changed`
  let cache: { key: string; raw: string | null; value: StoredNote[] } | null = null

  const storageKey = () => `${name}:v1:${owner}`

  function notify() {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(changeEvent))
  }
  ownerListeners.add(notify)

  function read(): StoredNote[] {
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
    const value = parse(raw, max)
    cache = { key, raw, value }
    return value
  }

  function write(list: StoredNote[]) {
    try {
      window.localStorage.setItem(storageKey(), JSON.stringify(list.slice(0, max)))
    } catch {
      // Storage full or disabled: these lists are a convenience, never an error.
    }
    notify()
  }

  /** Title or notebook changed: update the entry in place, without moving it. */
  function update(id: string, patch: Partial<Pick<StoredNote, 'title' | 'notebookId'>>) {
    const list = read()
    const current = list.find((r) => r.id === id)
    if (!current) return
    const next = { ...current, ...patch }
    if (next.title === current.title && next.notebookId === current.notebookId) return
    write(list.map((r) => (r === current ? next : r)))
  }

  function remove(id: string) {
    const list = read()
    if (list.some((r) => r.id === id)) write(list.filter((r) => r.id !== id))
  }

  /** Changes made here and in the other windows of the browser. */
  function subscribe(onChange: () => void) {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === storageKey()) onChange()
    }
    window.addEventListener(changeEvent, onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(changeEvent, onChange)
      window.removeEventListener('storage', onStorage)
    }
  }

  /** Empty during server rendering. */
  const readOnServer = () => EMPTY

  return { read, write, update, remove, subscribe, readOnServer }
}
