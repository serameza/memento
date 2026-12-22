'use client'

import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { FolderInput, Pin } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useNoteNavIndex } from '@/lib/navigation/use-note-nav-index'
import type { NotebookHue } from '@/lib/theme/notebook-colors'

/** The inbox list shows this many rows around the open note; the rest is one click away. */
const INBOX_ROWS = 50

interface NotebookSwitcherPopoverProps {
  noteId: string
  notebookId: string | null
  /** Name of the notebook, or the inbox label. */
  name: string
  hue: NotebookHue
  /** Show "Move this note…" (not for read-only notes). */
  canMove: boolean
  onOpenNote: (noteId: string, notebookId: string | null) => void
  onOpenNotebook: () => void
  /** Hands the trigger to the notebook picker, which anchors itself to it. */
  onMove: (anchor: HTMLElement | null) => void
}

/**
 * The note's notebook in the breadcrumb: a popover with the notes of that notebook (jump to one),
 * a link to the notebook, and "Move this note…".
 */
export function NotebookSwitcherPopover({
  noteId,
  notebookId,
  name,
  hue,
  canMove,
  onOpenNote,
  onOpenNotebook,
  onMove,
}: NotebookSwitcherPopoverProps) {
  const { t } = useLanguage()
  const { data: index } = useNoteNavIndex()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const movingRef = useRef(false)

  const { rows, hidden } = useMemo(() => {
    const all = (index ?? []).filter((n) => (n.notebookId ?? null) === (notebookId ?? null))
    if (notebookId || all.length <= INBOX_ROWS) return { rows: all, hidden: 0 }
    const at = Math.max(
      0,
      all.findIndex((n) => n.id === noteId),
    )
    const start = Math.max(0, Math.min(at - INBOX_ROWS / 2, all.length - INBOX_ROWS))
    return { rows: all.slice(start, start + INBOX_ROWS), hidden: all.length - INBOX_ROWS }
  }, [index, notebookId, noteId])

  const close = () => setOpen(false)

  const focusRow = (delta: number | 'first' | 'last') => {
    const items = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-row]') ?? [],
    )
    if (items.length === 0) return
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    const nextIndex =
      delta === 'first'
        ? 0
        : delta === 'last'
          ? items.length - 1
          : Math.min(items.length - 1, Math.max(0, (current === -1 ? 0 : current) + delta))
    items[nextIndex]?.focus()
  }

  const onListKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      focusRow(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      focusRow(-1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      focusRow('first')
    } else if (e.key === 'End') {
      e.preventDefault()
      focusRow('last')
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-label={t('editorNav.switchNote', { name })}
          aria-haspopup="dialog"
          className="-mx-1 hidden max-w-[14rem] shrink truncate rounded-md px-1 py-0.5 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent data-[state=open]:text-foreground sm:block"
          dir="auto"
        >
          {name}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-[320px] overflow-hidden p-0"
        onOpenAutoFocus={(e) => {
          // Land on the open note, so the arrow keys start from where you are.
          e.preventDefault()
          const list = listRef.current
          const current = list?.querySelector<HTMLButtonElement>('button[aria-current="true"]')
          const first = list?.querySelector<HTMLButtonElement>('button[data-row]')
          const target = current ?? first
          if (target) {
            target.focus({ preventScroll: true })
            target.scrollIntoView({ block: 'center' })
          }
        }}
        onCloseAutoFocus={(e) => {
          // Going to the notebook picker: it takes the focus, not the trigger.
          if (movingRef.current) {
            e.preventDefault()
            movingRef.current = false
          }
        }}
      >
        <div className="flex h-10 items-center gap-2 border-b border-border ps-3 pe-2">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-[3px]"
            style={{ background: hue.solid }}
          />
          <span
            className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground"
            dir="auto"
          >
            {name}
          </span>
          <button
            type="button"
            onClick={() => {
              close()
              onOpenNotebook()
            }}
            className="shrink-0 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {notebookId ? t('editorNav.openNotebook') : t('editorNav.openInbox')}
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-1">
          {rows.length === 0 ? (
            <p className="px-2.5 py-2 text-[13px] text-muted-foreground">
              {t('editorNav.noNotes')}
            </p>
          ) : (
            <ul
              ref={listRef}
              aria-label={t('editorNav.notesOf', { name })}
              onKeyDown={onListKeyDown}
              className="space-y-px"
            >
              {rows.map((n) => {
                const current = n.id === noteId
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      data-row
                      aria-current={current ? 'true' : undefined}
                      onClick={() => {
                        close()
                        if (!current) onOpenNote(n.id, n.notebookId)
                      }}
                      className={cn(
                        'flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-start text-[13px] transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        current ? 'bg-accent font-medium text-foreground' : 'text-foreground',
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate" dir="auto">
                        {n.title || t('notes.untitled')}
                      </span>
                      {n.isPinned && (
                        <Pin
                          className="size-3 shrink-0 text-muted-foreground"
                          aria-label={t('editorNav.pinnedNote')}
                        />
                      )}
                    </button>
                  </li>
                )
              })}
              {hidden > 0 && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      close()
                      onOpenNotebook()
                    }}
                    className="flex h-8 w-full items-center rounded-md px-2.5 text-start text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t('editorNav.moreNotes', { count: hidden })}
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>

        {canMove && (
          <div className="border-t border-border p-1">
            <button
              type="button"
              onClick={() => {
                movingRef.current = true
                close()
                onMove(triggerRef.current)
              }}
              className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-start text-[13px] text-foreground transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FolderInput className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              {t('editorNav.moveNote')}
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
