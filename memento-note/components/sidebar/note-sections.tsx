'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight, Eraser, PinOff, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import { clearRecentNotes, removeRecentNote, useRecentNotes } from '@/lib/navigation/recent-notes'
import { SidebarNoteRow, type RowNote } from './note-row'

const RECENT_LIMIT = 5
const PINNED_LIMIT = 8

/** A folded/unfolded flag kept in this browser. Starts unfolded, so server and client agree. */
function usePersistedFold(storageKey: string, foldedByDefault = false) {
  const [folded, setFolded] = useState(foldedByDefault)
  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey)
      if (stored !== null) setFolded(stored === '1')
    } catch {
      /* private mode */
    }
  }, [storageKey])
  const toggle = useCallback(() => {
    setFolded((prev) => {
      const next = !prev
      try {
        localStorage.setItem(storageKey, next ? '1' : '0')
      } catch {
        /* private mode */
      }
      return next
    })
  }, [storageKey])
  return [folded, toggle] as const
}

const headerIconButton =
  'flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-shell-active hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Foldable section with the same header as "Notebooks": title (click to fold), quiet hover action. */
function SidebarSection({
  title,
  foldKey,
  headerAction,
  children,
}: {
  title: string
  foldKey: string
  headerAction?: {
    icon: React.ComponentType<{ size?: number }>
    label: string
    onClick: () => void
  }
  children: React.ReactNode
}) {
  const [folded, toggleFold] = usePersistedFold(foldKey)
  const ActionIcon = headerAction?.icon
  return (
    <section className="mt-1">
      <div className="group/header flex h-7 items-center gap-1 px-2 ps-4">
        <h2 className="min-w-0 flex-1 text-xs font-medium text-muted-foreground">
          <button
            type="button"
            onClick={toggleFold}
            aria-expanded={!folded}
            className="flex max-w-full items-center gap-1 rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="truncate">{title}</span>
            <ChevronRight
              size={10}
              aria-hidden
              className={cn(
                'shrink-0 transition-[transform,opacity] duration-150 motion-reduce:transition-none rtl:-scale-x-100',
                folded
                  ? 'opacity-100'
                  : 'rotate-90 opacity-0 group-hover/header:opacity-100 group-focus-within/header:opacity-100 max-md:opacity-100 rtl:-rotate-90',
              )}
            />
          </button>
        </h2>
        {headerAction && ActionIcon && (
          <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover/header:opacity-100 focus-within:opacity-100 max-md:opacity-100">
            <button
              type="button"
              onClick={headerAction.onClick}
              className={headerIconButton}
              title={headerAction.label}
              aria-label={headerAction.label}
            >
              <ActionIcon size={12} />
            </button>
          </div>
        )}
      </div>
      {!folded && <div className="space-y-px px-2">{children}</div>}
    </section>
  )
}

type NavNoteLite = RowNote & { isPinned: boolean }

type NoteSectionsProps = {
  /** Every active note of the account, display titles. */
  notes: NavNoteLite[]
  /** False until the first load of `notes` finished (then unknown ids in "Recent" are dropped). */
  indexLoaded: boolean
  openNoteId: string | null
  /** Dot colour of a notebook (null = neutral, for the inbox). */
  dotColorFor: (notebookId: string | null) => string | null
  onOpen: (note: RowNote) => void
  onMenu: (note: RowNote, anchor: HTMLElement, point: { x: number; y: number }) => void
  onUnpin: (noteId: string) => void
  /** Notes already on screen elsewhere in the sidebar (the unfolded tree): not repeated in "Recent". */
  hiddenFromRecent?: ReadonlySet<string>
}

/** "Pinned" then "Recent": both hidden when empty. */
export function NoteSections({
  notes,
  indexLoaded,
  openNoteId,
  dotColorFor,
  onOpen,
  onMenu,
  onUnpin,
  hiddenFromRecent,
}: NoteSectionsProps) {
  const { t, language } = useLanguage()
  const recent = useRecentNotes()
  const [pinnedExpanded, setPinnedExpanded] = useState(false)

  const pinned = useMemo(() => notes.filter((n) => n.isPinned), [notes])

  const recents = useMemo<RowNote[]>(() => {
    const byId = new Map(notes.map((n) => [n.id, n]))
    const pinnedIds = new Set(pinned.map((n) => n.id))
    const out: RowNote[] = []
    for (const r of recent) {
      if (pinnedIds.has(r.id) || hiddenFromRecent?.has(r.id)) continue
      const live = byId.get(r.id)
      if (live) out.push({ id: live.id, title: live.title, notebookId: live.notebookId })
      else if (!indexLoaded)
        out.push({ id: r.id, title: r.title || t('notes.untitled'), notebookId: r.notebookId })
      if (out.length >= RECENT_LIMIT) break
    }
    return out
  }, [recent, notes, pinned, indexLoaded, hiddenFromRecent, t])

  const shownPinned = pinnedExpanded ? pinned : pinned.slice(0, PINNED_LIMIT)
  // Both lists sit behind one line, folded by default, so the notebooks keep the room.
  const [groupFolded, toggleGroup] = usePersistedFold('memento-sidebar-fold-quick', true)
  const total = pinned.length + recents.length
  if (total === 0) return null
  const groupTitle = [
    pinned.length > 0 && t('sidebarNav.pinned'),
    recents.length > 0 && t('sidebarNav.recent'),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="mt-1.5">
      <button
        type="button"
        onClick={toggleGroup}
        aria-expanded={!groupFolded}
        className="mx-2 flex h-7 w-[calc(100%-1rem)] items-center gap-1.5 rounded-lg pe-1.5 ps-2.5 text-start text-xs font-medium text-muted-foreground transition-colors hover:bg-shell-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10"
      >
        <ChevronRight
          size={12}
          aria-hidden
          className={cn(
            'shrink-0 transition-transform duration-150 motion-reduce:transition-none rtl:-scale-x-100',
            !groupFolded && 'rotate-90 rtl:-rotate-90',
          )}
        />
        <span className="min-w-0 flex-1 truncate">{groupTitle}</span>
        <span className="shrink-0 font-mono font-normal tabular-nums">
          {new Intl.NumberFormat(language).format(total)}
        </span>
      </button>
      {!groupFolded && (
        <>
          {pinned.length > 0 && (
            <SidebarSection title={t('sidebarNav.pinned')} foldKey="memento-sidebar-fold-pinned">
              {shownPinned.map((n) => (
                <SidebarNoteRow
                  key={n.id}
                  note={n}
                  variant="section"
                  isOpen={openNoteId === n.id}
                  dotColor={dotColorFor(n.notebookId)}
                  action={{
                    icon: PinOff,
                    label: t('sidebarNav.unpin'),
                    onClick: () => onUnpin(n.id),
                  }}
                  onOpen={onOpen}
                  onMenu={onMenu}
                />
              ))}
              {pinned.length > PINNED_LIMIT && !pinnedExpanded && (
                <button
                  type="button"
                  onClick={() => setPinnedExpanded(true)}
                  className="flex h-[26px] w-full items-center rounded-lg pe-2 ps-[18px] text-start text-[12px] text-muted-foreground transition-colors hover:bg-shell-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="ps-[18px]">
                    {t('todayView.showMore', { count: pinned.length - PINNED_LIMIT })}
                  </span>
                </button>
              )}
            </SidebarSection>
          )}
          {recents.length > 0 && (
            <SidebarSection
              title={t('sidebarNav.recent')}
              foldKey="memento-sidebar-fold-recent"
              headerAction={{
                icon: Eraser,
                label: t('sidebarNav.clearHistory'),
                onClick: clearRecentNotes,
              }}
            >
              {recents.map((n) => (
                <SidebarNoteRow
                  key={n.id}
                  note={n}
                  variant="section"
                  isOpen={openNoteId === n.id}
                  dotColor={dotColorFor(n.notebookId)}
                  action={{
                    icon: X,
                    label: t('sidebarNav.removeFromHistory'),
                    onClick: () => removeRecentNote(n.id),
                  }}
                  onOpen={onOpen}
                  onMenu={onMenu}
                />
              ))}
            </SidebarSection>
          )}
        </>
      )}
    </div>
  )
}
