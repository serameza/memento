/** Opens a note in the editor (new tab). Route: /home?openNote=… */
export function openNoteInNewTab(noteId: string) {
  window.open(`/home?openNote=${encodeURIComponent(noteId)}`, '_blank', 'noopener,noreferrer')
}

/**
 * Open a note in the editor with its notebook selected, as the notebook list does
 * (/home?notebook=…&forceList=1&openNote=…). Inbox notes (no notebook) open from the inbox.
 */
export function noteInNotebookPath(noteId: string, notebookId: string | null | undefined): string {
  const params = new URLSearchParams()
  if (notebookId) params.set('notebook', notebookId)
  params.set('forceList', '1')
  params.set('openNote', noteId)
  return `/home?${params.toString()}`
}

/** Permanent address to share or bookmark a note: /n/<id>-<slug-of-title>. */
export function notePermalink(noteId: string, title?: string | null): string {
  const slug = (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `/n/${encodeURIComponent(noteId)}${slug ? `-${slug}` : ''}`
}
