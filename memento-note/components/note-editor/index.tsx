'use client'

import { NoteEditorProvider } from './note-editor-context'
import { NoteEditorFullPage } from './note-editor-full-page'
import { NoteEditorDialog } from './note-editor-dialog'
import { NoteEditorPeekHost } from './note-editor-peek-host'
import { Note } from '@/lib/types'

interface NoteEditorProps {
  note: Note
  readOnly?: boolean
  onClose: () => void
  fullPage?: boolean
  onNoteSaved?: (savedNote: Note) => void
  /** New note: if it is closed without anything written, delete it instead of keeping "Untitled". */
  onDiscardedIfEmpty?: (noteId: string) => void
}

export function NoteEditor({
  note,
  readOnly,
  onClose,
  fullPage = false,
  onNoteSaved,
  onDiscardedIfEmpty,
}: NoteEditorProps) {
  return (
    <NoteEditorProvider
      note={note}
      readOnly={readOnly}
      fullPage={fullPage}
      onNoteSaved={onNoteSaved}
      onDiscardedIfEmpty={onDiscardedIfEmpty}
    >
      <NoteEditorPeekHost noteId={note.id} fullPage={fullPage}>
        {fullPage ? (
          <NoteEditorFullPage onClose={onClose} />
        ) : (
          <NoteEditorDialog onClose={onClose} />
        )}
      </NoteEditorPeekHost>
    </NoteEditorProvider>
  )
}
