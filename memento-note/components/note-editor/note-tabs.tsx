'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence } from 'motion/react'
import { X } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useNotebooks } from '@/context/notebooks-context'
import { MenuSurface, menuItemClass } from '@/components/sidebar/menu-surface'
import { saveBeforeLeavingNote } from '@/lib/navigation/leave-note'
import {
  closeNoteTab,
  closeOtherNoteTabs,
  moveNoteTab,
  useNoteTabs,
} from '@/lib/navigation/note-tabs'
import { noteInNotebookPath } from '@/lib/navigation/open-note'
import { useNoteNavIndex } from '@/lib/navigation/use-note-nav-index'
import { notebookHueFor } from './notebook-trail'

/**
 * The notes opened so far, as tabs above the editor (computers and tablets; a phone has no room
 * for them). Rendered outside the editor, which is replaced on every note change. Nothing shows
 * for a single note: the breadcrumb already names it.
 *
 * A click opens the note, the cross or a middle click closes its tab, a drag moves it, a right
 * click opens a menu. Keyboard: one stop for the strip, arrows between tabs, Delete to close.
 */
export function NoteTabs({ activeNoteId }: { activeNoteId: string }) {
  const { t } = useLanguage()
  const router = useRouter()
  const { notebooks } = useNotebooks()
  const { data: index } = useNoteNavIndex()
  const stored = useNoteTabs()
  const stripRef = useRef<HTMLDivElement>(null)
  const draggedRef = useRef<string | null>(null)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)

  const tabs = useMemo(() => {
    const byId = new Map((index ?? []).map((note) => [note.id, note]))
    return stored.map((tab) => {
      const note = byId.get(tab.id) ?? tab
      // A shared note sits in its owner's notebook, unknown here: it opens from the inbox.
      const known = notebooks.some((notebook) => notebook.id === note.notebookId)
      return {
        id: tab.id,
        title: note.title || t('notes.untitled'),
        notebookId: known ? note.notebookId : null,
      }
    })
  }, [stored, index, notebooks, t])

  const activeIndex = tabs.findIndex((tab) => tab.id === activeNoteId)
  const visible = tabs.length > 1

  // The tab of a note just opened arrives after the note: its position tells when it is there.
  useEffect(() => {
    if (!visible) return
    stripRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeIndex, activeNoteId, visible])

  const open = useCallback(
    async (tab: (typeof tabs)[number]) => {
      if (tab.id === activeNoteId || !(await saveBeforeLeavingNote())) return
      router.push(noteInNotebookPath(tab.id, tab.notebookId), { scroll: false })
    },
    [activeNoteId, router],
  )

  const close = useCallback(
    async (id: string) => {
      if (id === activeNoteId) {
        const neighbour = tabs[activeIndex + 1] ?? tabs[activeIndex - 1]
        if (!neighbour || !(await saveBeforeLeavingNote())) return
        router.push(noteInNotebookPath(neighbour.id, neighbour.notebookId), { scroll: false })
      }
      closeNoteTab(id)
    },
    [activeIndex, activeNoteId, router, tabs],
  )

  const closeOthers = async (id: string) => {
    const kept = tabs.find((tab) => tab.id === id)
    if (!kept) return
    if (id !== activeNoteId) {
      if (!(await saveBeforeLeavingNote())) return
      router.push(noteInNotebookPath(kept.id, kept.notebookId), { scroll: false })
    }
    closeOtherNoteTabs(id)
  }

  if (!visible) return null

  const focusTab = (position: number) =>
    stripRef.current?.querySelectorAll<HTMLElement>('[data-note-tab]')[position]?.focus()

  const onKeyDown = (e: KeyboardEvent<HTMLElement>, position: number, id: string) => {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const last = tabs.length - 1
    const target = {
      ArrowRight: position + (rtl ? -1 : 1),
      ArrowLeft: position + (rtl ? 1 : -1),
      Home: 0,
      End: last,
    }[e.key]
    if (target !== undefined) {
      e.preventDefault()
      focusTab(Math.max(0, Math.min(last, target)))
    } else if (e.key === 'Delete') {
      e.preventDefault()
      void close(id)
      focusTab(position === last ? position - 1 : position + 1)
    } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault()
      const rect = e.currentTarget.getBoundingClientRect()
      setMenu({ id, x: rect.left, y: rect.bottom + 4 })
    }
  }

  /** The dragged tab takes the place of the one under the pointer once past its middle. */
  const onDragOver = (e: React.DragEvent<HTMLElement>, position: number) => {
    const dragged = draggedRef.current
    if (!dragged) return
    e.preventDefault()
    const from = tabs.findIndex((tab) => tab.id === dragged)
    if (from === -1 || from === position) return
    const rect = e.currentTarget.getBoundingClientRect()
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const pastMiddle = e.clientX > rect.left + rect.width / 2 !== rtl
    if (from < position === pastMiddle) moveNoteTab(dragged, position)
  }

  return (
    <div
      ref={stripRef}
      role="toolbar"
      aria-label={t('noteTabs.label')}
      // A plain mouse wheel only turns vertically: it moves the strip sideways.
      onWheel={(e) => {
        if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY
      }}
      className="hidden h-10 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border bg-surface-subtle px-2 [scrollbar-width:none] md:flex print:hidden [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab, position) => {
        const active = position === activeIndex
        const closeLabel = t('noteTabs.closeNamed', { title: tab.title })
        return (
          <div
            key={tab.id}
            draggable
            onDragStart={(e) => {
              draggedRef.current = tab.id
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('text/plain', tab.title)
            }}
            onDragOver={(e) => onDragOver(e, position)}
            onDrop={(e) => draggedRef.current && e.preventDefault()}
            onDragEnd={() => {
              draggedRef.current = null
            }}
            // Middle click closes, as in a browser (and never starts the browser's autoscroll).
            onMouseDown={(e) => e.button === 1 && e.preventDefault()}
            onAuxClick={(e) => e.button === 1 && void close(tab.id)}
            onContextMenu={(e) => {
              e.preventDefault()
              setMenu({ id: tab.id, x: e.clientX, y: e.clientY })
            }}
            className={cn(
              'group/tab relative flex h-[30px] w-[190px] min-w-[132px] shrink items-center rounded-lg text-[13px] transition-colors duration-150 motion-reduce:transition-none',
              active
                ? 'bg-background text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            <button
              type="button"
              data-note-tab
              tabIndex={position === Math.max(activeIndex, 0) ? 0 : -1}
              aria-current={active ? 'page' : undefined}
              aria-keyshortcuts="Delete"
              title={tab.title}
              onClick={() => void open(tab)}
              onKeyDown={(e) => onKeyDown(e, position, tab.id)}
              className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-lg ps-2.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span
                aria-hidden
                className="size-[7px] shrink-0 rounded-[2px]"
                style={{ background: notebookHueFor(notebooks, tab.notebookId).solid }}
              />
              <span className="min-w-0 flex-1 truncate" dir="auto">
                {tab.title}
              </span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={closeLabel}
              title={closeLabel}
              onClick={() => void close(tab.id)}
              className={cn(
                'mx-1 inline-flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-opacity duration-150 hover:bg-accent hover:text-foreground motion-reduce:transition-none',
                !active &&
                  'opacity-0 group-focus-within/tab:opacity-100 group-hover/tab:opacity-100 [@media(hover:none)]:opacity-100',
              )}
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        )
      })}

      <AnimatePresence>
        {menu && (
          <MenuSurface
            key={`${menu.id}-${menu.x}-${menu.y}`}
            x={menu.x}
            y={menu.y}
            label={t('noteTabs.actions')}
            onClose={() => setMenu(null)}
          >
            <button
              type="button"
              role="menuitem"
              className={menuItemClass}
              onClick={() => {
                setMenu(null)
                void close(menu.id)
              }}
            >
              {t('noteTabs.close')}
            </button>
            <button
              type="button"
              role="menuitem"
              className={menuItemClass}
              onClick={() => {
                setMenu(null)
                void closeOthers(menu.id)
              }}
            >
              {t('noteTabs.closeOthers')}
            </button>
          </MenuSurface>
        )}
      </AnimatePresence>
    </div>
  )
}
