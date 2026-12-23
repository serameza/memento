/**
 * Notes created since the page was loaded, and not yet written in: closing them empty deletes them.
 * The value is the title Memento gave them (the date of a journal entry), which counts as empty.
 */
const freshNotes = new Map<string, string>()

export function markFreshNote(noteId: string, automaticTitle = '') {
  freshNotes.set(noteId, automaticTitle)
}

export function isFreshNote(noteId: string): boolean {
  return freshNotes.has(noteId)
}

export function freshNoteTitle(noteId: string): string {
  return freshNotes.get(noteId) ?? ''
}

export function forgetFreshNote(noteId: string) {
  freshNotes.delete(noteId)
}
