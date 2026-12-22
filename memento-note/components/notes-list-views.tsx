'use client'

import { useMemo, useState, useEffect, useCallback, useRef, memo } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import type { Note } from '@/lib/types'
import { NotesEditorialView, EditorialNoteMenu } from '@/components/notes-editorial-view'
import type { NoteCollectionActions } from '@/lib/note-change-sync'
import {
  getNoteDisplayTitle,
  getNoteFeedImage,
  getNoteListExcerpt,
  getNotePlainExcerpt,
  prepareNoteIllustrationForGrid,
} from '@/lib/note-preview'
import { sanitizeIllustrationSvg } from '@/lib/sanitize-content'
import { useLanguage } from '@/lib/i18n'
import { useNotebooks } from '@/context/notebooks-context'
import { useLabelsQuery } from '@/lib/query-hooks'
import { getAISettings } from '@/app/actions/ai-settings'
import { generateNoteIllustrationSvg } from '@/app/actions/note-illustration'
import { NoteTagPills } from '@/components/note-tag-pills'
import {
  dateTextDirection,
  formatNoteListDate,
  formatDayHeading,
  formatNoteCalendarDate,
  localDayKey,
} from '@/lib/utils/format-localized-date'
import { useListPreferences } from '@/hooks/use-list-preferences'
import { NotePeekContent } from '@/components/note-peek/note-peek-content'
import { Button } from '@/components/ui/button'
import { motion } from 'motion/react'
import { toast } from 'sonner'
import {
  Pin,
  ChevronUp,
  ChevronDown,
  Wind,
  Trash2,
  Sparkles,
  Loader2,
  Rows3,
  AlignJustify,
  PanelRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useHydrated } from '@/lib/use-hydrated'
import { NoteSelectCheckbox } from '@/components/note-select-checkbox'
import { useShowLabs } from '@/context/labs-context'
import { GeneratedCover } from '@/components/generated-cover'
import { getNotebookHue, INBOX_HUE, type NotebookHue } from '@/lib/theme/notebook-colors'

export type NotesLayoutMode = 'grid' | 'list' | 'table' | 'kanban' | 'gallery'
export type NotesClassicLayoutMode = 'grid' | 'list' | 'table'

export function isClassicLayoutMode(mode: NotesLayoutMode): mode is NotesClassicLayoutMode {
  return mode === 'grid' || mode === 'list' || mode === 'table'
}

type NotebookRef = { id: string; name: string; color?: string | null }

/** Hue of a note's notebook (inbox: neutral). */
function hueForNote(note: Note, notebooks: NotebookRef[]): NotebookHue {
  const nb = note.notebookId ? notebooks.find((n) => n.id === note.notebookId) : null
  return nb ? getNotebookHue(nb) : INBOX_HUE
}

/** Lundi 0 h, heure locale. */
function startOfWeek(now: Date): number {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

type NoteSection = {
  key: 'pinned' | 'week' | 'earlier' | 'other'
  title: string | null
  notes: Note[]
}

/** The gallery is split into sections ("Pinned", "This week"…) from this many notes. */
const GALLERY_SECTIONS_MIN_NOTES = 10

/**
 * Sections of the gallery and list: "Pinned", then "This week" / "Earlier" when the
 * order is chronological (the received order is kept within each section).
 */
function useNoteSections(
  pinnedNotes: Note[],
  unpinnedNotes: Note[],
  groupByDate: boolean,
): NoteSection[] {
  const { t } = useLanguage()
  // Splitting by week depends on the browser's time zone: only after hydration.
  const hydrated = useHydrated()
  return useMemo(() => {
    const sections: NoteSection[] = []
    if (pinnedNotes.length > 0)
      sections.push({ key: 'pinned', title: t('notebookView.pinned'), notes: pinnedNotes })
    if (unpinnedNotes.length === 0) return sections
    if (!groupByDate || !hydrated) {
      sections.push({
        key: 'other',
        title: pinnedNotes.length > 0 ? t('notebookView.otherNotes') : null,
        notes: unpinnedNotes,
      })
      return sections
    }
    const weekStart = startOfWeek(new Date())
    const week: Note[] = []
    const earlier: Note[] = []
    for (const note of unpinnedNotes) {
      if (new Date(note.updatedAt).getTime() >= weekStart) week.push(note)
      else earlier.push(note)
    }
    const weekSection: NoteSection = { key: 'week', title: t('notebookView.thisWeek'), notes: week }
    const earlierSection: NoteSection = {
      key: 'earlier',
      title: t('notebookView.earlier'),
      notes: earlier,
    }
    // "Oldest first": the older section comes first.
    const firstIsOld = earlier.length > 0 && unpinnedNotes[0] === earlier[0]
    for (const section of firstIsOld
      ? [earlierSection, weekSection]
      : [weekSection, earlierSection]) {
      if (section.notes.length > 0) sections.push(section)
    }
    return sections
  }, [pinnedNotes, unpinnedNotes, groupByDate, hydrated, t])
}

function NoteGridIllustrationButton({
  busy,
  onClick,
  onDelete,
  hasIllustration,
  className,
}: {
  busy: boolean
  onClick: (e: React.MouseEvent) => void
  onDelete?: (e: React.MouseEvent) => void
  hasIllustration?: boolean
  className?: string
}) {
  const { t } = useLanguage()
  return (
    <div className={cn('absolute bottom-2 end-2 flex items-center gap-1.5 z-10', className)}>
      {hasIllustration && onDelete && (
        <button
          type="button"
          aria-label={t('notes.deleteIllustration')}
          title={t('notes.deleteIllustration')}
          className="flex size-7 items-center justify-center rounded-md border border-border bg-background text-destructive transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:size-11"
          onClick={onDelete}
          onPointerDown={(e) => e.stopPropagation()}
          disabled={busy}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
      <button
        type="button"
        aria-label={
          hasIllustration ? t('notes.regenerateIllustration') : t('notes.generateIllustration')
        }
        title={
          hasIllustration ? t('notes.regenerateIllustration') : t('notes.generateIllustration')
        }
        className="flex size-7 items-center justify-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:size-11"
        onClick={onClick}
        onPointerDown={(e) => e.stopPropagation()}
        disabled={busy}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Sparkles className="h-3.5 w-3.5 text-ai" />
        )}
      </button>
    </div>
  )
}

/** Generates or removes a card's AI illustration. */
function useNoteIllustrationActions(
  note: Note,
  aiIllustrationEnabled: boolean | undefined,
  onNoteIllustrationGenerated?: (noteId: string) => void | Promise<void>,
  onNoteIllustrationDeleted?: (noteId: string) => void | Promise<void>,
) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)

  const handleGenerateSvg = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!aiIllustrationEnabled || busy) return
    setBusy(true)
    try {
      const res = await generateNoteIllustrationSvg(note.id, { skipRevalidation: true })
      if (!res.ok) {
        toast.error(res.error)
      } else {
        toast.success(t('notes.illustrationGenerated'))
        await onNoteIllustrationGenerated?.(note.id)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteSvg = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (busy) return
    setBusy(true)
    try {
      const { updateNote } = await import('@/app/actions/notes')
      await updateNote(note.id, { illustrationSvg: null })
      await onNoteIllustrationDeleted?.(note.id)
    } catch {
      toast.error(t('notes.deleteError'))
    } finally {
      setBusy(false)
    }
  }

  return { busy, handleGenerateSvg, handleDeleteSvg }
}

/** AI-generated illustration cover with its actions (regenerate, delete). */
function NoteIllustrationCover({
  note,
  aiIllustrationEnabled,
  busy,
  onRegenerate,
  onDelete,
}: {
  note: Note
  aiIllustrationEnabled?: boolean
  busy: boolean
  onRegenerate: (e: React.MouseEvent) => void
  onDelete: (e: React.MouseEvent) => void
}) {
  return (
    <>
      <div
        className="absolute inset-0 h-full w-full overflow-hidden bg-surface-subtle"
        dangerouslySetInnerHTML={{
          __html: sanitizeIllustrationSvg(
            prepareNoteIllustrationForGrid(note.illustrationSvg || ''),
          ),
        }}
        aria-hidden
      />
      {aiIllustrationEnabled && (
        <NoteGridIllustrationButton
          busy={busy}
          onClick={onRegenerate}
          onDelete={onDelete}
          hasIllustration
          className="opacity-0 transition-opacity duration-150 group-hover/card:opacity-100 group-focus-within/card:opacity-100 [@media(hover:none)]:opacity-100"
        />
      )}
    </>
  )
}

type NotesListViewsProps = {
  notes: Note[]
  pinnedNotes?: Note[]
  layoutMode: NotesLayoutMode
  onOpen: (note: Note, readOnly?: boolean) => void
  onOpenHistory?: (note: Note) => void
  notebookName?: string
  onGridReorder?: (orderedIds: string[]) => void | Promise<void>
  /** "This week" / "Earlier" sections (chronological order only). */
  groupByDate?: boolean
  /** Notes from several notebooks: dot and notebook name in the meta line. */
  showNotebook?: boolean
  selection?: {
    selectedIds: ReadonlySet<string>
    onToggle: (id: string) => void
    onToggleAll?: () => void
    allSelected?: boolean
  }
} & Partial<NoteCollectionActions>

export function NotesListViews({
  notes,
  pinnedNotes = [],
  layoutMode,
  onOpen,
  onOpenHistory,
  notebookName,
  onTogglePin,
  onDeleteNote,
  onArchiveNote,
  onMoveToNotebook,
  onNotePatch,
  onNoteIllustrationGenerated,
  onNoteIllustrationDeleted,
  onGridReorder,
  groupByDate = false,
  showNotebook = false,
  selection,
}: NotesListViewsProps) {
  const { t, language } = useLanguage()
  const hydrated = useHydrated()
  const { data: session } = useSession()
  const { notebooks } = useNotebooks()
  const { data: allLabels = [] } = useLabelsQuery()
  const [sortColumn, setSortColumn] = useState<'title' | 'notebook' | 'modified' | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>(null)
  const [aiIllustrationEnabled, setAiIllustrationEnabled] = useState(false)

  useEffect(() => {
    if (!session?.user?.id) {
      setAiIllustrationEnabled(false)
      return
    }
    getAISettings(session.user.id)
      .then((s) => setAiIllustrationEnabled(s.paragraphRefactor !== false))
      .catch(() => setAiIllustrationEnabled(false))
  }, [session?.user?.id])

  const untitled = t('notes.untitled')

  const unpinnedNotes = useMemo(() => notes.filter((n) => !n.isPinned), [notes])
  const sections = useNoteSections(pinnedNotes, unpinnedNotes, groupByDate)

  const allDisplayNotes = useMemo(() => {
    return [...pinnedNotes, ...unpinnedNotes]
  }, [unpinnedNotes, pinnedNotes])

  const handleSort = (field: 'title' | 'notebook' | 'modified') => {
    if (sortColumn !== field) {
      setSortColumn(field)
      setSortDirection('asc')
    } else if (sortDirection === 'asc') {
      setSortDirection('desc')
    } else {
      setSortColumn(null)
      setSortDirection(null)
    }
  }

  const sortedNotes = useMemo(() => {
    if (!sortColumn || !sortDirection) return allDisplayNotes
    const copy = [...allDisplayNotes]
    return copy.sort((a, b) => {
      let valA: string | number = ''
      let valB: string | number = ''
      if (sortColumn === 'title') {
        valA = getNoteDisplayTitle(a, untitled).toLowerCase()
        valB = getNoteDisplayTitle(b, untitled).toLowerCase()
      } else if (sortColumn === 'notebook') {
        valA = notebooks.find((nb) => nb.id === a.notebookId)?.name?.toLowerCase() || ''
        valB = notebooks.find((nb) => nb.id === b.notebookId)?.name?.toLowerCase() || ''
      } else {
        valA = new Date(a.updatedAt).getTime()
        valB = new Date(b.updatedAt).getTime()
      }
      if (valA < valB) return sortDirection === 'asc' ? -1 : 1
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1
      return 0
    })
  }, [allDisplayNotes, sortColumn, sortDirection, notebooks, untitled])

  const SortIcon = ({ field }: { field: typeof sortColumn }) =>
    sortColumn === field ? (
      sortDirection === 'asc' ? (
        <ChevronUp size={12} />
      ) : (
        <ChevronDown size={12} />
      )
    ) : null

  if (layoutMode === 'grid') {
    // Under ten notes, sections of one or two cards leave most of the screen empty: one grid.
    const gallerySections: NoteSection[] =
      allDisplayNotes.length < GALLERY_SECTIONS_MIN_NOTES
        ? [{ key: 'other', title: null, notes: allDisplayNotes }]
        : sections
    return (
      <NotesGallery
        sections={gallerySections}
        displayNotes={allDisplayNotes}
        untitled={untitled}
        allLabels={allLabels}
        notebooks={notebooks}
        showNotebook={showNotebook}
        aiIllustrationEnabled={aiIllustrationEnabled}
        onOpen={onOpen}
        onOpenHistory={onOpenHistory}
        onTogglePin={onTogglePin}
        onDeleteNote={onDeleteNote}
        onArchiveNote={onArchiveNote}
        onMoveToNotebook={onMoveToNotebook}
        onNotePatch={onNotePatch}
        onNoteIllustrationGenerated={onNoteIllustrationGenerated}
        onNoteIllustrationDeleted={onNoteIllustrationDeleted}
        onGridReorder={onGridReorder}
        selection={selection}
      />
    )
  }

  if (layoutMode === 'table') {
    const th = 'h-9 px-3 text-start text-xs font-medium text-muted-foreground'
    return (
      <div className="mx-auto w-full max-w-[1120px] overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-start">
          <thead>
            <tr className="border-b border-border">
              {selection && (
                <th className="w-10 px-3">
                  <NoteSelectCheckbox
                    checked={!!selection.allSelected}
                    onToggle={() => selection.onToggleAll?.()}
                    label={selection.allSelected ? t('notes.deselectAll') : t('notes.selectAll')}
                  />
                </th>
              )}
              <th
                className={cn(th, 'w-[40%] cursor-pointer hover:text-foreground')}
                onClick={() => handleSort('title')}
                aria-sort={
                  sortColumn === 'title'
                    ? sortDirection === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
              >
                <span className="inline-flex items-center gap-1">
                  {t('notes.tableTitle')} <SortIcon field="title" />
                </span>
              </th>
              <th
                className={cn(th, 'w-[18%] cursor-pointer hover:text-foreground')}
                onClick={() => handleSort('notebook')}
                aria-sort={
                  sortColumn === 'notebook'
                    ? sortDirection === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
              >
                <span className="inline-flex items-center gap-1">
                  {t('notes.tableNotebook')} <SortIcon field="notebook" />
                </span>
              </th>
              <th className={cn(th, 'w-[26%]')}>{t('notes.tableLabels')}</th>
              <th
                className={cn(th, 'w-[16%] cursor-pointer hover:text-foreground')}
                onClick={() => handleSort('modified')}
                aria-sort={
                  sortColumn === 'modified'
                    ? sortDirection === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
              >
                <span className="inline-flex items-center gap-1">
                  {t('notes.tableModified')} <SortIcon field="modified" />
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sortedNotes.map((note) => {
              const title = getNoteDisplayTitle(note, untitled)
              const nb = notebooks.find((n) => n.id === note.notebookId)
              return (
                <tr
                  key={note.id}
                  onClick={() => onOpen(note)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onOpen(note)
                  }}
                  tabIndex={0}
                  role="button"
                  className="group h-10 cursor-pointer transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none"
                >
                  {selection && (
                    <td className="w-10 px-3">
                      <NoteSelectCheckbox
                        checked={selection.selectedIds.has(note.id)}
                        onToggle={() => selection.onToggle(note.id)}
                        label={t('notes.selectNote')}
                      />
                    </td>
                  )}
                  <td className="max-w-[320px] px-3 text-sm font-medium text-foreground">
                    <span className="flex min-w-0 items-center gap-2">
                      {note.isPinned && (
                        <Pin
                          size={12}
                          className="shrink-0 text-muted-foreground"
                          aria-label={t('notebookView.pinned')}
                        />
                      )}
                      <span className="truncate" dir="auto">
                        {title}
                      </span>
                    </span>
                  </td>
                  <td className="max-w-[160px] px-3 text-[13px] text-muted-foreground">
                    {nb ? (
                      <span className="block truncate" dir="auto">
                        {nb.name}
                      </span>
                    ) : (
                      <span className="text-faint-foreground">—</span>
                    )}
                  </td>
                  <td className="px-3">
                    <NoteTagPills
                      labelNames={note.labels}
                      allLabels={allLabels}
                      max={3}
                      className="flex-nowrap"
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 font-mono text-xs tabular-nums text-muted-foreground">
                    {hydrated ? formatNoteListDate(note.updatedAt, language) : ''}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <NotesList
      pinnedNotes={pinnedNotes}
      unpinnedNotes={unpinnedNotes}
      sections={sections}
      groupByDate={groupByDate}
      onOpen={onOpen}
      notebookName={notebookName}
      showNotebook={showNotebook}
      onOpenHistory={onOpenHistory}
      onTogglePin={onTogglePin}
      onDeleteNote={onDeleteNote}
      onArchiveNote={onArchiveNote}
      onMoveToNotebook={onMoveToNotebook}
      onNotePatch={onNotePatch}
      onNoteIllustrationGenerated={onNoteIllustrationGenerated}
      selection={selection}
    />
  )
}

/* ──────────────────────────────────────────────
   List view: day groups, density, keyboard, reading pane
   ────────────────────────────────────────────── */

/** Canvas width from which the reading pane fits (list ≥ 300 px + note ≥ 560 px + margins). */
const READING_PANE_MIN_WIDTH = 1000

function NotesList({
  pinnedNotes,
  unpinnedNotes,
  sections,
  groupByDate,
  onOpen,
  notebookName,
  showNotebook,
  selection,
  ...actions
}: {
  pinnedNotes: Note[]
  unpinnedNotes: Note[]
  sections: NoteSection[]
  groupByDate: boolean
  onOpen: (note: Note, readOnly?: boolean) => void
  notebookName?: string
  showNotebook: boolean
  selection?: NotesSelection
} & Pick<NotesListViewsProps, 'onOpenHistory' | 'onNoteIllustrationGenerated'> &
  NoteCollectionActions) {
  const { t, language } = useLanguage()
  const hydrated = useHydrated()
  const { density, readingPane, setDensity, setReadingPane } = useListPreferences()
  const containerRef = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(false)

  useEffect(() => {
    // Measure the canvas, not the list: the list itself is narrow until the pane is on.
    const el =
      containerRef.current?.closest<HTMLElement>('[data-list-canvas]') ?? containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) =>
      setWide(entry.contentRect.width >= READING_PANE_MIN_WIDTH),
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const paneActive = readingPane && wide

  // Chronological order: one group per calendar day (local time, after hydration).
  const listSections = useMemo(() => {
    if (!groupByDate || !hydrated)
      return sections.map((s) => ({ ...s, key: s.key as string, byDay: false }))
    const out: { key: string; title: string | null; notes: Note[]; byDay: boolean }[] = []
    if (pinnedNotes.length > 0)
      out.push({ key: 'pinned', title: t('notebookView.pinned'), notes: pinnedNotes, byDay: false })
    const now = new Date()
    for (const note of unpinnedNotes) {
      const key = localDayKey(note.updatedAt)
      const last = out[out.length - 1]
      if (last && last.key === key) last.notes.push(note)
      else
        out.push({
          key,
          title: formatDayHeading(note.updatedAt, language, now),
          notes: [note],
          byDay: true,
        })
    }
    return out
  }, [groupByDate, hydrated, sections, pinnedNotes, unpinnedNotes, language, t])

  const flatNotes = useMemo(() => listSections.flatMap((s) => s.notes), [listSections])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  useEffect(() => {
    if (!paneActive) return
    if (!selectedId || !flatNotes.some((n) => n.id === selectedId))
      setSelectedId(flatNotes[0]?.id ?? null)
  }, [paneActive, flatNotes, selectedId])
  const selectedNote = paneActive ? (flatNotes.find((n) => n.id === selectedId) ?? null) : null

  // ↑ ↓ (or j / k) move between rows; Enter opens (handled on the row).
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const target = e.target as HTMLElement
    if (target.closest('input, textarea, [contenteditable="true"], [role="menu"]')) return
    const down = e.key === 'ArrowDown' || e.key === 'j'
    const up = e.key === 'ArrowUp' || e.key === 'k'
    if (!down && !up) return
    const rows = Array.from(
      containerRef.current?.querySelectorAll<HTMLElement>('[data-note-row]') ?? [],
    )
    if (rows.length === 0) return
    e.preventDefault()
    const current = target.closest<HTMLElement>('[data-note-row]')
    const index = current ? rows.indexOf(current) : -1
    const next = rows[Math.min(rows.length - 1, Math.max(0, index + (down ? 1 : -1)))] ?? rows[0]
    next.focus()
    next.scrollIntoView({ block: 'nearest' })
  }

  // "↑ ↓ …" is keyboard help: shown from the first keyboard focus on a row, not to mouse readers.
  const [keyboardHint, setKeyboardHint] = useState(false)
  const handleFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    if (keyboardHint) return
    const el = e.target as HTMLElement
    let byKeyboard = false
    try {
      byKeyboard = el.matches('[data-note-row]:focus-visible')
    } catch {
      byKeyboard = false
    }
    if (byKeyboard) setKeyboardHint(true)
  }

  const compact = density === 'compact'
  const segment = (active: boolean) =>
    cn(
      'flex h-7 w-8 items-center justify-center rounded-[7px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
      active
        ? 'bg-card text-foreground shadow-[0_1px_2px_rgb(36_30_24/0.08)]'
        : 'text-muted-foreground hover:text-foreground',
    )

  const list = (
    <div className="min-w-0">
      {listSections.map((section, i) => (
        <section key={section.key} className={cn(i === 0 ? 'pt-1' : compact ? 'pt-5' : 'pt-7')}>
          {section.title && (
            <h2
              className={cn(
                'z-10 -mx-1 mb-1 bg-background/95 px-1 py-1.5 text-[13px] font-medium text-foreground',
                section.byDay && 'sticky top-[var(--list-sticky-top,0px)]',
              )}
            >
              {section.title}
              <span className="ms-2 font-mono text-xs font-normal tabular-nums text-muted-foreground">
                {section.notes.length}
              </span>
            </h2>
          )}
          <NotesEditorialView
            notes={section.notes}
            onOpen={onOpen}
            notebookName={notebookName}
            showNotebook={showNotebook}
            selection={selection}
            dateGutter
            density={paneActive ? 'comfortable' : density}
            timeOnly={section.byDay}
            pane={
              paneActive ? { selectedId, onSelect: (note) => setSelectedId(note.id) } : undefined
            }
            {...actions}
          />
        </section>
      ))}
    </div>
  )

  return (
    <div ref={containerRef} className="w-full" onKeyDown={handleKeyDown} onFocus={handleFocus}>
      {/* Display controls: density, reading pane (on phones, density is in the "View" sheet) */}
      <div className="flex items-center justify-end gap-2 pt-4 max-md:hidden">
        {keyboardHint && (
          <span className="me-auto hidden text-xs text-muted-foreground @min-[640px]/canvas:inline">
            {t('notebookView.keyboardHint')}
          </span>
        )}
        {!paneActive && (
          <div
            role="radiogroup"
            aria-label={t('notebookView.density')}
            className="flex items-center gap-0.5 rounded-[10px] bg-muted p-[3px]"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!compact}
              title={t('notebookView.densityComfortable')}
              aria-label={t('notebookView.densityComfortable')}
              onClick={() => setDensity('comfortable')}
              className={segment(!compact)}
            >
              <Rows3 size={14} aria-hidden />
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={compact}
              title={t('notebookView.densityCompact')}
              aria-label={t('notebookView.densityCompact')}
              onClick={() => setDensity('compact')}
              className={segment(compact)}
            >
              <AlignJustify size={14} aria-hidden />
            </button>
          </div>
        )}
        {wide && (
          <button
            type="button"
            aria-pressed={readingPane}
            title={t('notebookView.readingPane')}
            aria-label={t('notebookView.readingPane')}
            onClick={() => setReadingPane(!readingPane)}
            className={cn(
              'flex h-[34px] items-center gap-1.5 rounded-[10px] px-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              readingPane
                ? 'bg-accent text-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            <PanelRight size={15} aria-hidden />
            <span className="hidden @min-[760px]/canvas:inline">
              {t('notebookView.readingPane')}
            </span>
          </button>
        )}
      </div>

      {paneActive ? (
        <div className="grid grid-cols-[minmax(300px,400px)_minmax(0,1fr)] items-start gap-8 pt-2">
          {list}
          <ReadingPane note={selectedNote} onOpen={onOpen} notebookName={notebookName} />
        </div>
      ) : (
        list
      )}
    </div>
  )
}

/** Right-hand preview of the selected note (reading pane). Read-only; "Open" goes to the editor. */
function ReadingPane({
  note,
  onOpen,
  notebookName,
}: {
  note: Note | null
  onOpen: (note: Note) => void
  notebookName?: string
}) {
  const { t, language } = useLanguage()
  const { notebooks } = useNotebooks()
  const { data: allLabels = [] } = useLabelsQuery()
  if (!note) {
    return (
      <div className="sticky top-[calc(var(--list-sticky-top,0px)+8px)] flex h-64 items-center justify-center rounded-2xl border border-dashed border-border text-sm text-muted-foreground">
        {t('notebookView.readingPaneEmpty')}
      </div>
    )
  }
  const nb = note.notebookId ? notebooks.find((n) => n.id === note.notebookId) : null
  const hue = nb ? getNotebookHue(nb) : INBOX_HUE
  const title = getNoteDisplayTitle(note, t('notes.untitled'))
  return (
    <aside
      aria-label={t('notebookView.readingPane')}
      className="sticky top-[calc(var(--list-sticky-top,0px)+8px)] flex max-h-[calc(100dvh-var(--list-sticky-top,0px)-40px)] min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card"
    >
      <div className="flex items-center gap-3 border-b border-border px-6 py-3">
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-[3px]"
          style={{ background: hue.solid }}
        />
        <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground" dir="auto">
          {nb ? nb.name : notebookName || t('sidebar.inbox')}
          <span className="mx-1.5" aria-hidden>
            ·
          </span>
          <span className="font-mono text-xs">
            {formatNoteCalendarDate(note.updatedAt, language)}
          </span>
        </span>
        <Button variant="ink" size="sm" onClick={() => onOpen(note)}>
          {t('notebookView.openNote')}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-10 pt-7">
        <h2
          className="font-serif text-[32px] font-normal leading-[1.1] tracking-[-0.02em] text-foreground"
          dir="auto"
        >
          {title}
        </h2>
        <NoteTagPills labelNames={note.labels} allLabels={allLabels} max={6} className="mt-3" />
        <div className="mt-6 text-[15px] text-body-ink">
          <NotePeekContent note={note} />
        </div>
      </div>
    </aside>
  )
}

type NotesSelection = {
  selectedIds: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll?: () => void
  allSelected?: boolean
}

type GridCardSharedProps = {
  note: Note
  index: number
  untitled: string
  allLabels: { name: string; type?: 'ai' | 'user' }[]
  notebooks: NotebookRef[]
  showNotebook?: boolean
  aiIllustrationEnabled?: boolean
  onOpen: (note: Note) => void
  onOpenHistory?: (note: Note) => void
  /** Card in a dense section (4 columns): slightly smaller title. */
  compact?: boolean
  isOverlay?: boolean
  selection?: NotesSelection
} & NoteCollectionActions

/** Gallery: sections of white cards, with drag and drop. */
function NotesGallery({
  sections,
  displayNotes,
  onGridReorder,
  ...cardProps
}: {
  sections: NoteSection[]
  displayNotes: Note[]
  onGridReorder?: (orderedIds: string[]) => void | Promise<void>
} & Omit<GridCardSharedProps, 'note' | 'index' | 'isOverlay' | 'compact'>) {
  const [activeId, setActiveId] = useState<string | null>(null)

  const activeNote = useMemo(
    () => displayNotes.find((n) => n.id === activeId) ?? null,
    [displayNotes, activeId],
  )

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  )

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id as string)
  }, [])

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      setActiveId(null)
      if (!over || active.id === over.id || !onGridReorder) return

      const activeIdx = displayNotes.findIndex((n) => n.id === active.id)
      const overIdx = displayNotes.findIndex((n) => n.id === over.id)
      if (activeIdx === -1 || overIdx === -1) return

      const activeNoteItem = displayNotes[activeIdx]
      const overNoteItem = displayNotes[overIdx]
      if (activeNoteItem.isPinned !== overNoteItem.isPinned) return

      const reordered = arrayMove(displayNotes, activeIdx, overIdx)
      onGridReorder(reordered.map((n) => n.id))
    },
    [displayNotes, onGridReorder],
  )

  const sortEnabled = Boolean(onGridReorder)
  let offset = 0

  return (
    <DndContext
      id="notes-grid-masonry"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="w-full">
        {sections.map((section, i) => {
          const indexOffset = offset
          offset += section.notes.length
          return (
            <section key={section.key} className={cn(i === 0 ? 'pt-7' : 'pt-9')}>
              {section.title && (
                <h2 className="mb-3.5 text-[13px] font-medium text-muted-foreground">
                  {section.title}
                </h2>
              )}
              <NotesGridSection
                notes={section.notes}
                sortEnabled={sortEnabled}
                indexOffset={indexOffset}
                compact={section.key !== 'pinned'}
                {...cardProps}
              />
            </section>
          )
        })}
      </div>

      <DragOverlay dropAnimation={{ duration: 200, easing: 'ease' }}>
        {activeNote ? (
          <div className="cursor-grabbing rounded-2xl opacity-95 shadow-warm">
            <GridCard
              note={activeNote}
              index={0}
              isOverlay
              compact={!activeNote.isPinned}
              {...cardProps}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

function NotesGridSection({
  notes,
  sortEnabled,
  indexOffset = 0,
  compact = false,
  ...cardProps
}: Omit<GridCardSharedProps, 'note' | 'index' | 'isOverlay'> & {
  notes: Note[]
  sortEnabled?: boolean
  indexOffset?: number
}) {
  const ids = useMemo(() => notes.map((n) => n.id), [notes])

  const grid = (
    <div
      className={cn(
        'grid grid-cols-1 items-stretch gap-[18px] @min-[560px]/canvas:grid-cols-2 @min-[900px]/canvas:grid-cols-3',
        compact && '@min-[1180px]/canvas:grid-cols-4',
      )}
    >
      {notes.map((note, index) =>
        sortEnabled ? (
          <SortableGridCard
            key={note.id}
            note={note}
            index={indexOffset + index}
            compact={compact}
            {...cardProps}
          />
        ) : (
          <GridCard
            key={note.id}
            note={note}
            index={indexOffset + index}
            compact={compact}
            {...cardProps}
          />
        ),
      )}
    </div>
  )

  if (!sortEnabled) return grid

  return (
    <SortableContext items={ids} strategy={rectSortingStrategy}>
      {grid}
    </SortableContext>
  )
}

const SortableGridCard = memo(function SortableGridCard(props: GridCardSharedProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.note.id,
  })

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      // The card itself takes focus and opens from the keyboard.
      tabIndex={-1}
      {...listeners}
      className={cn(
        'flex touch-none cursor-grab flex-col active:cursor-grabbing [&>*]:flex-1',
        isDragging && 'opacity-40',
      )}
    >
      <GridCard {...props} />
    </div>
  )
})

const GridCard = memo(function GridCard({
  note,
  index,
  untitled,
  allLabels,
  notebooks,
  showNotebook,
  aiIllustrationEnabled,
  onOpen,
  onOpenHistory,
  onTogglePin,
  onDeleteNote,
  onArchiveNote,
  onMoveToNotebook,
  onNotePatch,
  onNoteIllustrationGenerated,
  onNoteIllustrationDeleted,
  compact = false,
  isOverlay = false,
  selection,
}: GridCardSharedProps) {
  const router = useRouter()
  const { t, language } = useLanguage()
  const showLabs = useShowLabs()
  const hydrated = useHydrated()
  const title = getNoteDisplayTitle(note, untitled)
  const coverImg = getNoteFeedImage(note)
  const hue = hueForNote(note, notebooks)
  const notebook =
    showNotebook && note.notebookId ? notebooks.find((n) => n.id === note.notebookId) : null
  const isSelected = selection?.selectedIds.has(note.id) ?? false
  const {
    busy: illustrationBusy,
    handleGenerateSvg,
    handleDeleteSvg,
  } = useNoteIllustrationActions(
    note,
    aiIllustrationEnabled,
    onNoteIllustrationGenerated,
    onNoteIllustrationDeleted,
  )
  // A broken image falls back to the notebook's banner.
  const [imageFailed, setImageFailed] = useState(false)
  // Regular tile: a real image (or the AI illustration) large on top; otherwise a thin banner
  // in the notebook's colour, so each tile keeps a visual cue without wasted space.
  const coverKind: 'image' | 'illustration' | 'band' =
    coverImg && !imageFailed ? 'image' : note.illustrationSvg ? 'illustration' : 'band'
  // Same excerpt as the list: starts at the body, without the title, bullets or headings.
  const excerpt = getNoteListExcerpt(note, title)
  // Relative dates ("Today", "Yesterday") depend on the visitor's time zone: client only.
  const dateStr = hydrated ? formatNoteListDate(note.updatedAt, language) : ''
  const dateDir = dateTextDirection(language)

  const handleBrainstormClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    const seed = `${title}\n\n${getNotePlainExcerpt(note, 140)}`.trim() || title
    router.push(
      `/brainstorm?seed=${encodeURIComponent(seed.slice(0, 300))}&sourceNoteId=${note.id}`,
    )
  }

  return (
    <motion.article
      initial={isOverlay || !hydrated ? false : { opacity: 0 }}
      animate={isOverlay ? undefined : { opacity: 1 }}
      transition={
        isOverlay || !hydrated
          ? undefined
          : { delay: Math.min(index, 12) * 0.02, duration: 0.18, ease: 'easeOut' }
      }
      onClick={() => onOpen(note)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(note)
        }
      }}
      tabIndex={isOverlay ? -1 : 0}
      aria-label={title}
      className={cn(
        'group/card relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-card transition-[border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
        note.isPinned ? 'shadow-warm' : 'hover:shadow-warm',
        isSelected ? 'border-foreground/30' : 'border-border hover:border-foreground/15',
      )}
    >
      {coverKind !== 'band' ? (
        <div className="relative aspect-[16/9] shrink-0 overflow-hidden border-b border-border bg-surface-subtle">
          {coverKind === 'image' && (
            <img
              src={coverImg!}
              alt=""
              loading="lazy"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover/card:scale-[1.05] group-focus-visible/card:scale-[1.05] motion-reduce:transition-none motion-reduce:group-hover/card:scale-100"
            />
          )}
          {coverKind === 'illustration' && (
            <NoteIllustrationCover
              note={note}
              aiIllustrationEnabled={aiIllustrationEnabled}
              busy={illustrationBusy}
              onRegenerate={handleGenerateSvg}
              onDelete={handleDeleteSvg}
            />
          )}
        </div>
      ) : (
        <div className="h-14 shrink-0 overflow-hidden border-b border-border" aria-hidden>
          <GeneratedCover band seed={note.id} hue={hue} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-2 px-[18px] pb-4 pt-4">
        <h3
          className={cn(
            'line-clamp-2 break-words font-serif font-normal text-foreground [overflow-wrap:anywhere]',
            compact
              ? 'text-[19px] leading-[1.22]'
              : 'text-[21px] leading-[1.18] tracking-[-0.01em]',
          )}
          dir="auto"
        >
          {title}
        </h3>

        {excerpt && (
          <p
            className="line-clamp-3 break-words text-[13px] leading-[1.55] text-muted-foreground [overflow-wrap:anywhere]"
            dir="auto"
          >
            {excerpt}
          </p>
        )}

        <NoteTagPills labelNames={note.labels} allLabels={allLabels} max={3} className="mt-0.5" />

        {/* Tile footer, always in the same place: date in mono, notebook (multi-notebook views) */}
        <div className="mt-auto flex min-h-5 min-w-0 items-center gap-2 pt-2 font-mono text-xs tabular-nums text-muted-foreground">
          {selection && !isOverlay && (
            <NoteSelectCheckbox
              checked={isSelected}
              onToggle={() => selection.onToggle(note.id)}
              label={t('notes.selectNote')}
            />
          )}
          <bdi dir={dateDir} className="shrink-0">
            {dateStr}
          </bdi>
          {notebook && (
            <>
              <span aria-hidden className="select-none">
                ·
              </span>
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-[3px]"
                style={{ background: hue.solid }}
              />
              <bdi className="min-w-0 truncate font-sans" dir="auto">
                {notebook.name}
              </bdi>
            </>
          )}
        </div>
      </div>

      {/* Actions revealed on hover / focus; always visible on touch screens */}
      {!isOverlay && (
        <div
          className="absolute end-2.5 top-2.5 z-10 flex items-center gap-0.5 rounded-lg border border-border bg-background p-0.5 opacity-0 transition-opacity duration-150 group-hover/card:opacity-100 group-focus-within/card:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {showLabs && (
            <button
              type="button"
              onClick={handleBrainstormClick}
              className="flex size-7 items-center justify-center rounded-[5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:size-11"
              title={t('notes.brainstormThisIdea')}
              aria-label={t('notes.brainstormThisIdeaAria')}
            >
              <Wind size={14} />
            </button>
          )}
          <EditorialNoteMenu
            note={note}
            onOpen={onOpen}
            onOpenHistory={onOpenHistory}
            onTogglePin={onTogglePin}
            onDeleteNote={onDeleteNote}
            onArchiveNote={onArchiveNote}
            onMoveToNotebook={onMoveToNotebook}
            onNotePatch={onNotePatch}
            aiIllustrationEnabled={aiIllustrationEnabled}
            onNoteIllustrationGenerated={onNoteIllustrationGenerated}
            quickPin
          />
        </div>
      )}
    </motion.article>
  )
})
