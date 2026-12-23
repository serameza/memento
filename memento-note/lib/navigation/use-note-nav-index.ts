'use client'

import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getNoteNavIndex, type NavNote } from '@/app/actions/note-navigation'
import { NOTE_CHANGE_EVENT, type NoteChangeEvent } from '@/lib/note-change-sync'
import { getNoteDisplayTitle } from '@/lib/note-preview'
import { closeNoteTab, updateNoteTab } from '@/lib/navigation/note-tabs'
import { removeRecentNote, updateRecentNote } from '@/lib/navigation/recent-notes'

export const NOTE_NAV_INDEX_KEY = ['note-nav-index'] as const

/**
 * The light list of every active note (id, display title, notebook, pinned), shared by the
 * sidebar and the editor. Kept current from the app's note change events: titles, notebook moves
 * and pins are patched in place (order stays stable while you type); creations refetch.
 * Also keeps the "Recent" history and the open tabs in step (renamed, moved or deleted notes).
 */
export function useNoteNavIndex(enabled = true) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: NOTE_NAV_INDEX_KEY,
    queryFn: () => getNoteNavIndex(),
    enabled,
    staleTime: 60_000,
  })

  useEffect(() => {
    if (!enabled) return
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<NoteChangeEvent>).detail
      if (!detail) return
      if (detail.type === 'deleted') {
        removeRecentNote(detail.noteId)
        closeNoteTab(detail.noteId)
        queryClient.setQueryData<NavNote[]>(NOTE_NAV_INDEX_KEY, (prev) =>
          prev?.filter((n) => n.id !== detail.noteId),
        )
        return
      }
      if (detail.type === 'created') {
        void queryClient.invalidateQueries({ queryKey: NOTE_NAV_INDEX_KEY })
        return
      }
      const note = detail.note
      const gone = Boolean(note.isArchived || (note as { trashedAt?: unknown }).trashedAt)
      if (gone) {
        removeRecentNote(note.id)
        closeNoteTab(note.id)
        queryClient.setQueryData<NavNote[]>(NOTE_NAV_INDEX_KEY, (prev) =>
          prev?.filter((n) => n.id !== note.id),
        )
        return
      }
      const title = getNoteDisplayTitle(
        { title: note.title ?? null, content: note.content ?? '', type: note.type ?? 'text' },
        '',
      )
      const notebookId = note.notebookId ?? null
      updateRecentNote(note.id, { title, notebookId })
      updateNoteTab(note.id, { title, notebookId })
      let pinChanged = false
      let known = false
      queryClient.setQueryData<NavNote[]>(NOTE_NAV_INDEX_KEY, (prev) => {
        if (!prev) return prev
        return prev.map((n) => {
          if (n.id !== note.id) return n
          known = true
          const isPinned = typeof note.isPinned === 'boolean' ? note.isPinned : n.isPinned
          if (isPinned !== n.isPinned) pinChanged = true
          if (n.title === title && n.notebookId === notebookId && n.isPinned === isPinned) return n
          return { ...n, title, notebookId, isPinned }
        })
      })
      // A pin changes the order (pinned notes first); an unknown note (restored, unarchived) is new here.
      if (pinChanged || !known) void queryClient.invalidateQueries({ queryKey: NOTE_NAV_INDEX_KEY })
    }
    window.addEventListener(NOTE_CHANGE_EVENT, onChange)
    return () => window.removeEventListener(NOTE_CHANGE_EVENT, onChange)
  }, [enabled, queryClient])

  return query
}
