'use client'

import React, { useCallback, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence } from 'motion/react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { useNotebooks } from '@/context/notebooks-context'
import { restoreNote } from '@/app/actions/notes'
import { moveNoteToNotebook, moveNoteToTrash, setNotePinned } from '@/lib/navigation/note-actions'
import { noteInNotebookPath, openNoteInNewTab } from '@/lib/navigation/open-note'
import { NOTE_NAV_INDEX_KEY } from '@/lib/navigation/use-note-nav-index'
import { MoveToNotebookPickerPortal } from '@/components/move-to-notebook-picker'
import { NoteContextMenu } from './note-menu'
import type { RowNote } from './note-row'

type Options = {
  /** Every active note (display titles), to read the current notebook / pin state of a note. */
  notes: (RowNote & { isPinned: boolean })[]
  openNoteId: string | null
  /** Counts shown in the sidebar (inbox, trash) may have changed. */
  onCountsChange: () => void
}

/**
 * Everything a note row can do in the sidebar: the right-click menu, moving to a notebook
 * (menu or drag and drop), pinning, trashing. Each action calls the server through
 * lib/navigation/note-actions (which broadcasts the change), toasts, and keeps the URL in step
 * when the note is the one open in the editor. `overlays` must be rendered once by the sidebar.
 */
export function useSidebarNoteActions({ notes, openNoteId, onCountsChange }: Options) {
  const { t } = useLanguage()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const { notebooks } = useNotebooks()
  const [menu, setMenu] = useState<{ note: RowNote; x: number; y: number } | null>(null)
  const [movingNote, setMovingNote] = useState<RowNote | null>(null)
  const anchorRef = useRef<HTMLElement | null>(null)

  const notesById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes])
  const fail = useCallback(() => toast.error(t('general.error')), [t])

  const openMenu = useCallback(
    (note: RowNote, anchor: HTMLElement, point: { x: number; y: number }) => {
      anchorRef.current = anchor
      setMenu({ note, x: point.x, y: point.y })
    },
    [],
  )

  const openNote = useCallback(
    (note: RowNote) =>
      router.push(
        noteInNotebookPath(note.id, notesById.get(note.id)?.notebookId ?? note.notebookId),
      ),
    [router, notesById],
  )

  const moveNote = useCallback(
    async (noteId: string, notebookId: string | null) => {
      const current = notesById.get(noteId)
      if (current && current.notebookId === notebookId) return
      try {
        await moveNoteToNotebook(noteId, notebookId)
      } catch {
        fail()
        return
      }
      const name = notebookId ? notebooks.find((n) => n.id === notebookId)?.name : null
      toast.success(name ? t('sidebarNav.movedTo', { name }) : t('sidebarNav.movedToInbox'))
      // The editor's breadcrumb follows the note.
      if (noteId === openNoteId) router.replace(noteInNotebookPath(noteId, notebookId))
    },
    [notesById, notebooks, openNoteId, router, t, fail],
  )

  const setPinned = useCallback(
    async (noteId: string, isPinned: boolean) => {
      try {
        await setNotePinned(noteId, isPinned)
      } catch {
        fail()
      }
    },
    [fail],
  )

  const trashNote = useCallback(
    async (note: RowNote) => {
      const notebookId = notesById.get(note.id)?.notebookId ?? note.notebookId
      try {
        await moveNoteToTrash(note.id, notebookId)
      } catch {
        fail()
        return
      }
      if (note.id === openNoteId) {
        const params = new URLSearchParams(searchParams.toString())
        params.delete('openNote')
        const qs = params.toString()
        router.replace(qs ? `${pathname}?${qs}` : pathname)
      }
      toast.success(t('sidebarNav.trashed'), {
        action: {
          label: t('sidebarNav.undo'),
          onClick: () => {
            restoreNote(note.id)
              .then(() => {
                void queryClient.invalidateQueries({ queryKey: NOTE_NAV_INDEX_KEY })
                onCountsChange()
              })
              .catch(fail)
          },
        },
      })
    },
    [notesById, openNoteId, searchParams, pathname, router, t, fail, queryClient, onCountsChange],
  )

  const closeMenu = useCallback(() => setMenu(null), [])

  const overlays = (
    <>
      {typeof window !== 'undefined' && (
        <AnimatePresence>
          {menu && (
            <NoteContextMenu
              key={`${menu.note.id}-${menu.x}-${menu.y}`}
              x={menu.x}
              y={menu.y}
              isPinned={notesById.get(menu.note.id)?.isPinned ?? false}
              onClose={closeMenu}
              onOpen={() => openNote(menu.note)}
              onOpenNewTab={() => openNoteInNewTab(menu.note.id)}
              onTogglePin={() =>
                void setPinned(menu.note.id, !(notesById.get(menu.note.id)?.isPinned ?? false))
              }
              onMove={() => setMovingNote(menu.note)}
              onTrash={() => void trashNote(menu.note)}
            />
          )}
        </AnimatePresence>
      )}
      <MoveToNotebookPickerPortal
        open={!!movingNote}
        onOpenChange={(open) => {
          if (!open) setMovingNote(null)
        }}
        anchorRef={anchorRef}
        notebooks={notebooks}
        currentNotebookId={
          movingNote ? (notesById.get(movingNote.id)?.notebookId ?? movingNote.notebookId) : null
        }
        onSelect={(notebookId) => {
          if (movingNote) void moveNote(movingNote.id, notebookId)
        }}
        align="start"
      />
    </>
  )

  return { openMenu, openNote, moveNote, setPinned, overlays }
}
