/**
 * Local safety copy of a note whose last save failed (offline, server error, conflict).
 * Browser-only, per note; cleared as soon as a save succeeds.
 */
const KEY_PREFIX = 'memento:note-draft:'

interface LocalDraft {
  title: string
  content: string
  savedAt: number
}

export function writeLocalDraft(noteId: string, title: string, content: string): void {
  try {
    const draft: LocalDraft = { title, content, savedAt: Date.now() }
    localStorage.setItem(KEY_PREFIX + noteId, JSON.stringify(draft))
  } catch {
    /* storage full or unavailable */
  }
}

export function readLocalDraft(noteId: string): LocalDraft | null {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + noteId)
    if (!raw) return null
    const draft = JSON.parse(raw) as LocalDraft
    return typeof draft?.content === 'string' && typeof draft.savedAt === 'number' ? draft : null
  } catch {
    return null
  }
}

export function clearLocalDraft(noteId: string): void {
  try {
    localStorage.removeItem(KEY_PREFIX + noteId)
  } catch {
    /* ignore */
  }
}

export function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}
