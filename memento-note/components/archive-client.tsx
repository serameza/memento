'use client'

import { useState, useCallback } from 'react'

import dynamic from 'next/dynamic'
import type { Note } from '@/lib/types'
import { NotesEditorialView } from '@/components/notes-editorial-view'
import { getNoteById, deleteNote, toggleArchive } from '@/app/actions/notes'
import { emitNoteChange } from '@/lib/note-change-sync'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { ConfirmDeleteNoteDialog } from '@/components/confirm-delete-note-dialog'
import { showNoteTrashedToast } from '@/lib/notes/trash-toast'
import { ArchiveHeader } from '@/components/archive-header'
import { VIEW_COLUMN_CLASS, VIEW_FRAME_CLASS } from '@/components/view-header'
import { cn } from '@/lib/utils'

const NoteEditor = dynamic(
  () => import('@/components/note-editor').then((m) => ({ default: m.NoteEditor })),
  { ssr: false },
)

interface ArchiveClientProps {
  notes: Note[]
}

export function ArchiveClient({ notes: initialNotes }: ArchiveClientProps) {
  const { t } = useLanguage()
  const [notes, setNotes] = useState<Note[]>(initialNotes)
  const [editingNote, setEditingNote] = useState<{ note: Note; readOnly: boolean } | null>(null)
  const [notePendingDelete, setNotePendingDelete] = useState<Note | null>(null)

  const handleOpen = useCallback(async (note: Note, readOnly = false) => {
    const fresh = await getNoteById(note.id)
    if (fresh) setEditingNote({ note: fresh, readOnly })
  }, [])

  const handleClose = useCallback(() => {
    setEditingNote(null)
  }, [])

  const handleArchiveNote = useCallback(
    async (note: Note) => {
      const nextArchived = !note.isArchived
      if (nextArchived) {
        setNotes((prev) => prev.filter((n) => n.id !== note.id))
      }
      try {
        await toggleArchive(note.id, nextArchived, { skipRevalidation: true })
        emitNoteChange({ type: 'updated', note: { ...note, isArchived: nextArchived } })
        toast.success(nextArchived ? t('notes.archived') : t('notes.unarchived'))
      } catch {
        if (nextArchived) setNotes((prev) => [note, ...prev])
        toast.error(t('general.error'))
      }
    },
    [t],
  )

  const handleDeleteNote = useCallback((note: Note) => {
    setNotePendingDelete(note)
  }, [])

  const confirmDeleteNote = useCallback(async () => {
    const note = notePendingDelete
    if (!note) return
    setNotePendingDelete(null)
    setNotes((prev) => prev.filter((n) => n.id !== note.id))
    try {
      await deleteNote(note.id, { skipRevalidation: true })
      emitNoteChange({ type: 'deleted', noteId: note.id, notebookId: note.notebookId })
      showNoteTrashedToast(note, t, () => setNotes((prev) => [note, ...prev]))
    } catch {
      setNotes((prev) => [note, ...prev])
      toast.error(t('general.error'))
    }
  }, [notePendingDelete, t])

  if (editingNote) {
    return (
      <NoteEditor
        key={editingNote.note.id}
        note={editingNote.note}
        readOnly={editingNote.readOnly}
        onClose={handleClose}
        onNoteSaved={(saved) => {
          setNotes((prev) => prev.map((n) => (n.id === saved.id ? { ...n, ...saved } : n)))
          emitNoteChange({ type: 'updated', note: saved })
        }}
        fullPage
      />
    )
  }

  return (
    <>
      <ArchiveHeader count={notes.length} />
      <div className={cn('flex-1 pb-20 pt-9', VIEW_FRAME_CLASS)}>
        <div className={VIEW_COLUMN_CLASS.reading}>
          {notes.length > 0 ? (
            <div className="border-t border-border pt-1">
              {/* Dot and name of the source notebook in each row's meta line */}
              <NotesEditorialView
                notes={notes}
                onOpen={handleOpen}
                onArchiveNote={handleArchiveNote}
                onDeleteNote={handleDeleteNote}
                showNotebook
              />
            </div>
          ) : (
            <div className="border-t border-border py-16">
              <p className="max-w-md font-serif text-xl text-muted-foreground" dir="auto">
                {t('appViews.archive.emptyDescription')}
              </p>
            </div>
          )}
        </div>
      </div>
      <ConfirmDeleteNoteDialog
        open={notePendingDelete != null}
        onOpenChange={(open) => {
          if (!open) setNotePendingDelete(null)
        }}
        onConfirm={confirmDeleteNote}
      />
    </>
  )
}
