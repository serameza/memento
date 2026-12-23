'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { getNoteDisplayTitle } from '@/lib/note-preview'
import { noteInNotebookPath } from '@/lib/navigation/open-note'
import { moveNoteToNotebook } from '@/lib/navigation/note-actions'
import { registerOpenNote } from '@/lib/navigation/leave-note'
import { openNextNoteInSameTab, openNoteTab } from '@/lib/navigation/note-tabs'
import { recordRecentNote } from '@/lib/navigation/recent-notes'
import { useNoteEditorContext } from './note-editor-context'

/** The notebook's note list (the inbox when there is no notebook). */
function notebookListPath(notebookId: string | null | undefined): string {
  const params = new URLSearchParams()
  if (notebookId) params.set('notebook', notebookId)
  params.set('forceList', '1')
  return `/home?${params.toString()}`
}

/** Every note shown in the full-page editor goes into the "Recent" history (sidebar, ⌘K) and has its tab. */
export function useRecordOpenedNote(enabled: boolean) {
  const { note } = useNoteEditorContext()
  useEffect(() => {
    if (!enabled) return
    const opened = {
      id: note.id,
      title: getNoteDisplayTitle(
        { title: note.title ?? null, content: note.content ?? '', type: note.type ?? 'text' },
        '',
      ),
      notebookId: note.notebookId ?? null,
    }
    recordRecentNote(opened)
    openNoteTab(opened)
    // Only a different note is a new entry: later title or notebook edits update it in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, note.id])
}

/** The tabs save the note on screen before opening another one, like the header does. */
export function useSaveBeforeTabChange(enabled: boolean) {
  const { state, actions, readOnly } = useNoteEditorContext()
  const latest = useRef({ state, actions })
  latest.current = { state, actions }

  useEffect(() => {
    if (!enabled || readOnly) return
    return registerOpenNote(async () => {
      // A save is already running: wait for it, so the note is up to date if its tab is reopened.
      const giveUpAt = Date.now() + 5000
      while (latest.current.state.isSaving && Date.now() < giveUpAt) {
        await new Promise((resolve) => window.setTimeout(resolve, 50))
      }
      return latest.current.actions.flushPendingEdits()
    })
  }, [enabled, readOnly])
}

/**
 * Leaving the open note from the header (breadcrumb, previous/next, move): pending edits are
 * saved first, exactly like the back arrow, so switching notes never loses typing. If the save
 * fails the user stays on the note.
 */
export function useEditorNoteNav() {
  const router = useRouter()
  const { t } = useLanguage()
  const { state, actions, note, readOnly, notebooks } = useNoteEditorContext()

  const latest = useRef({ state, actions })
  latest.current = { state, actions }

  // One navigation at a time: a second Alt+↓ before the next note has loaded must not skip a note.
  const busyRef = useRef(false)
  useEffect(() => {
    busyRef.current = false
  }, [note.id])

  const flush = useCallback(async (): Promise<boolean> => {
    const { state: s, actions: a } = latest.current
    // A save is already running: the editor saves anything newer when it unmounts.
    if (readOnly || s.isSaving) return true
    return a.flushPendingEdits()
  }, [readOnly])

  const navigate = useCallback(
    async (path: string, opts?: { replace?: boolean }): Promise<boolean> => {
      if (busyRef.current) return false
      busyRef.current = true
      const release = () =>
        window.setTimeout(() => {
          busyRef.current = false
        }, 1200)
      const saved = await flush()
      if (!saved) {
        busyRef.current = false
        return false
      }
      if (opts?.replace) router.replace(path, { scroll: false })
      else router.push(path, { scroll: false })
      release()
      return true
    },
    [flush, router],
  )

  const openNote = useCallback(
    (noteId: string, notebookId: string | null) => navigate(noteInNotebookPath(noteId, notebookId)),
    [navigate],
  )

  /** Previous / next: leafing through a notebook keeps the same tab instead of piling them up. */
  const turnToNote = useCallback(
    (noteId: string, notebookId: string | null) => {
      openNextNoteInSameTab(note.id, noteId)
      return openNote(noteId, notebookId)
    },
    [note.id, openNote],
  )

  const openNotebook = useCallback(
    (notebookId: string | null) => navigate(notebookListPath(notebookId)),
    [navigate],
  )

  /** Move the open note to a notebook (null = inbox); the header follows. */
  const moveCurrentNote = useCallback(
    async (notebookId: string | null) => {
      if (notebookId === (note.notebookId ?? null)) return
      if (!(await flush())) return
      try {
        await moveNoteToNotebook(note.id, notebookId)
      } catch {
        toast.error(t('general.error'))
        return
      }
      const name = notebookId ? notebooks.find((nb) => nb.id === notebookId)?.name : null
      toast.success(name ? t('editorNav.movedTo', { name }) : t('editorNav.movedToInbox'))
      router.replace(noteInNotebookPath(note.id, notebookId), { scroll: false })
    },
    [flush, note.id, note.notebookId, notebooks, router, t],
  )

  return { openNote, turnToNote, openNotebook, moveCurrentNote }
}
