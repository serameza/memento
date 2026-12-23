'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useNoteNavIndex } from '@/lib/navigation/use-note-nav-index'
import { useNoteEditorContext } from './note-editor-context'
import { useEditorNoteNav } from './use-editor-note-nav'
import { HEADER_ICON_BTN } from './header-styles'

/** Something modal is open (menu, dialog, popover list): Alt+arrows belong to it, not to the notes. */
function overlayIsOpen(): boolean {
  // Not every role="dialog" is modal: the Memory Echo margin card is one and stays on screen.
  return Boolean(
    document.querySelector(
      '[role="menu"], [role="listbox"], [role="alertdialog"], [role="dialog"][data-state="open"], [role="dialog"][aria-modal="true"]',
    ),
  )
}

/**
 * Previous / next note of the same notebook (inbox when the note has none), in the order of the
 * notebook list. Alt+↑ / Alt+↓ do the same from anywhere in the editor, caret included.
 * Nothing shows when the notebook holds a single note, or when the note is not part of a notebook
 * list (archived, shared).
 */
export function NotePrevNext() {
  const { t } = useLanguage()
  const { note } = useNoteEditorContext()
  const { turnToNote } = useEditorNoteNav()
  const { data: index } = useNoteNavIndex()

  const { prev, next, count } = useMemo(() => {
    const siblings = (index ?? []).filter(
      (n) => (n.notebookId ?? null) === (note.notebookId ?? null),
    )
    const i = siblings.findIndex((n) => n.id === note.id)
    if (i === -1) return { prev: null, next: null, count: 0 }
    return { prev: siblings[i - 1] ?? null, next: siblings[i + 1] ?? null, count: siblings.length }
  }, [index, note.id, note.notebookId])

  const [isApple, setIsApple] = useState(false)
  useEffect(() => {
    setIsApple(/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent))
  }, [])
  const alt = isApple ? '⌥' : 'Alt+'
  const prevLabel = `${t('editorNav.prevNote')} (${alt}↑)`
  const nextLabel = `${t('editorNav.nextNote')} (${alt}↓)`

  const target = useRef<{ prev: typeof prev; next: typeof next }>({ prev, next })
  target.current = { prev, next }
  const openRef = useRef(turnToNote)
  openRef.current = turnToNote

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      const to = e.key === 'ArrowUp' ? target.current.prev : target.current.next
      if (!to || overlayIsOpen()) return
      e.preventDefault()
      void openRef.current(to.id, to.notebookId)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  if (count < 2) return null

  const btn = cn(HEADER_ICON_BTN, 'size-7')
  return (
    <div
      className="hidden shrink-0 items-center sm:flex"
      role="group"
      aria-label={t('editorNav.prevNote') + ' / ' + t('editorNav.nextNote')}
    >
      <button
        type="button"
        title={prevLabel}
        aria-label={prevLabel}
        aria-keyshortcuts="Alt+ArrowUp"
        disabled={!prev}
        onClick={() => prev && void turnToNote(prev.id, prev.notebookId)}
        className={btn}
      >
        <ChevronUp className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        title={nextLabel}
        aria-label={nextLabel}
        aria-keyshortcuts="Alt+ArrowDown"
        disabled={!next}
        onClick={() => next && void turnToNote(next.id, next.notebookId)}
        className={btn}
      >
        <ChevronDown className="size-4" aria-hidden />
      </button>
    </div>
  )
}
