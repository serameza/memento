'use client'

import { useSearchParams } from 'next/navigation'

/**
 * Where "New note" leads: the open notebook when there is one, the inbox otherwise.
 * `home-client.tsx` creates the note on `?new=1` (in `?notebook=` when present) and opens it.
 * Shared by the sidebar button and the "+" of the mobile bottom bar.
 */
export function newNoteHref(notebookId: string | null | undefined): string {
  const params = new URLSearchParams()
  if (notebookId) params.set('notebook', notebookId)
  params.set('forceList', '1')
  params.set('new', '1')
  return `/home?${params.toString()}`
}

export function useNewNoteHref(): string {
  const searchParams = useSearchParams()
  return newNoteHref(searchParams.get('notebook'))
}
