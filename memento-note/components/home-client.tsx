'use client'

import React, { useState, useEffect, useCallback, useRef, useTransition, useMemo } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import { Note } from '@/lib/types'
import {
  getAllNotes,
  searchNotes,
  enableNoteHistory,
  getNoteById,
  createNote,
  deleteNote,
  togglePin,
  toggleArchive,
  updateNote,
  updateFullOrderWithoutRevalidation,
  bulkTrashNotes,
  bulkMoveNotes,
} from '@/app/actions/notes'
import {
  NotesListViews,
  type NotesLayoutMode,
  type NotesClassicLayoutMode,
  isClassicLayoutMode,
} from '@/components/notes-list-views'
import {
  NOTES_LAYOUT_STORAGE_KEY,
  parseNotesLayoutMode,
  setNotesLayoutPreference,
} from '@/lib/notes-view-preference'
import { useNotebookSchema } from '@/hooks/use-notebook-schema'
import { countPlainWords } from '@/lib/text/plain-text'
import {
  bootstrapStructuredNotebook,
  ensureKanbanStatusField,
  type BootstrapStructuredTarget,
} from '@/lib/structured-views/bootstrap-structured-notebook'

import { NotebookSuggestionToast } from '@/components/notebook-suggestion-toast'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  NotebookViewSheet,
  NotebookRenameDialog,
  NotebookTrashDialog,
} from '@/components/notebook-view-controls'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Plus,
  ArrowUpDown,
  Search,
  Sparkles,
  CheckSquare,
  FileText,
  FilePlus,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  FolderTree,
  X,
  LayoutGrid,
  List,
  Table,
  Columns3,
  CalendarDays,
  Wand2,
  Download,
  Upload,
  Globe,
  Presentation,
  ListFilter,
  MoreHorizontal,
  Loader2,
  Pencil,
  Palette,
  Trash2,
  Rows3,
  AlignJustify,
  PanelRight,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'
import { emitNoteChange, NOTE_CHANGE_EVENT, type NoteChangeEvent } from '@/lib/note-change-sync'
import { forgetFreshNote, isFreshNote, markFreshNote } from '@/lib/navigation/fresh-notes'
import { closeNoteTab } from '@/lib/navigation/note-tabs'
import { removeRecentNote } from '@/lib/navigation/recent-notes'
import { NoteTabs } from '@/components/note-editor/note-tabs'
import { useNotebooks } from '@/context/notebooks-context'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import { useEditorUI } from '@/context/editor-ui-context'
import { NoteHistoryModal } from '@/components/note-history-modal'
import { CreateNotebookDialog } from '@/components/create-notebook-dialog'
import { StudyPlannerDialog } from '@/components/wizard/study-planner-dialog'
import { NotebookOrganizerDialog } from '@/components/wizard/notebook-organizer-dialog'
import { toast } from 'sonner'
import { AnimatePresence, motion } from 'motion/react'
import { useListPreferences } from '@/hooks/use-list-preferences'
import { isDashboardHomeRoute } from '@/lib/dashboard/home-route'
import { notifyNewVersion } from '@/lib/new-version-toast'
import MainLoading from '@/app/(main)/loading'
import { ConfirmDeleteNoteDialog } from '@/components/confirm-delete-note-dialog'
import { showNoteTrashedToast, showNotesTrashedToast } from '@/lib/notes/trash-toast'
import { InboxBulkBar } from '@/components/inbox-bulk-bar'
import { InboxTriageReview } from '@/components/inbox-triage-review'
import Link from 'next/link'
import { GeneratedCover, NotebookTile } from '@/components/generated-cover'
import {
  getNotebookHue,
  hashString,
  INBOX_HUE,
  NOTEBOOK_HUES,
  type NotebookHue,
} from '@/lib/theme/notebook-colors'
import { useHydrated } from '@/lib/use-hydrated'

type SortOrder = 'newest' | 'oldest' | 'alpha' | 'manual'

const NoteEditor = dynamic(
  () => import('@/components/note-editor').then((m) => ({ default: m.NoteEditor })),
  { ssr: false, loading: MainLoading },
)
const BatchOrganizationDialog = dynamic(
  () =>
    import('@/components/batch-organization-dialog').then((m) => ({
      default: m.BatchOrganizationDialog,
    })),
  { ssr: false },
)
const NotebookSummaryDialog = dynamic(
  () =>
    import('@/components/notebook-summary-dialog').then((m) => ({
      default: m.NotebookSummaryDialog,
    })),
  { ssr: false },
)
const OrganizeNotebookDialog = dynamic(
  () =>
    import('@/components/organize-notebook-dialog').then((m) => ({
      default: m.OrganizeNotebookDialog,
    })),
  { ssr: false },
)
const DashboardView = dynamic(
  () => import('@/components/dashboard-view').then((m) => ({ default: m.DashboardView })),
  { ssr: false, loading: MainLoading },
)
const NotebookSiteDialog = dynamic(
  () =>
    import('@/components/wizard/notebook-site-dialog').then((m) => ({
      default: m.NotebookSiteDialog,
    })),
  { ssr: false },
)
const NotebookSlidesDialog = dynamic(
  () =>
    import('@/components/wizard/notebook-slides-dialog').then((m) => ({
      default: m.NotebookSlidesDialog,
    })),
  { ssr: false },
)
const StructuredViewsIntro = dynamic(
  () =>
    import('@/components/structured-views/structured-views-intro').then((m) => ({
      default: m.StructuredViewsIntro,
    })),
  { ssr: false },
)
const StructuredViewsWizard = dynamic(
  () =>
    import('@/components/structured-views/structured-views-wizard').then((m) => ({
      default: m.StructuredViewsWizard,
    })),
  { ssr: false },
)
const StructuredViewsHelpBanner = dynamic(
  () =>
    import('@/components/structured-views/structured-views-help-banner').then((m) => ({
      default: m.StructuredViewsHelpBanner,
    })),
  { ssr: false },
)
const StructuredViewsContainer = dynamic(
  () =>
    import('@/components/structured-views/structured-views-container').then((m) => ({
      default: m.StructuredViewsContainer,
    })),
  { ssr: false },
)
const AddPropertyDialog = dynamic(
  () =>
    import('@/components/structured-views/add-property-dialog').then((m) => ({
      default: m.AddPropertyDialog,
    })),
  { ssr: false },
)

type InitialSettings = {
  showRecentNotes: boolean
  noteHistory: boolean
  noteHistoryMode: 'manual' | 'auto'
  aiAssistantEnabled: boolean
}

interface HomeClientProps {
  /** Null on the dashboard, which shows no list. */
  initialNotes: Note[] | null
  initialSettings: InitialSettings
  initialLayoutMode?: NotesLayoutMode
  /** Display kept by the notebook in the address, known before the list of notebooks is loaded. */
  initialNotebookView?: string | null
}

/** Quiet skeletons shaped like the active view. */
function NotesViewSkeleton({ layout, label }: { layout: NotesLayoutMode; label: string }) {
  if (layout === 'grid') {
    return (
      <div
        role="status"
        aria-label={label}
        className="grid grid-cols-1 gap-[18px] pt-7 @min-[560px]/canvas:grid-cols-2 @min-[900px]/canvas:grid-cols-3"
      >
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ))}
      </div>
    )
  }
  if (layout === 'table' || layout === 'kanban') {
    return (
      <div role="status" aria-label={label} className="divide-y divide-border pt-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex h-10 items-center gap-6">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-24" />
            <Skeleton className="ms-auto h-3 w-16" />
          </div>
        ))}
      </div>
    )
  }
  return (
    <div role="status" aria-label={label} className="divide-y divide-border pt-1">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="space-y-2.5 py-5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-4/5" />
        </div>
      ))}
    </div>
  )
}

/**
 * Notebook banner: a wide 1200 x 180 composition of rings and contour lines in the
 * notebook's hue. A 16:9 cover stretched over the full width would only show an enlarged
 * strip, so the banner has its own geometry, stable per notebook.
 */
function NotebookBanner({ seed, hue }: { seed: string; hue: NotebookHue }) {
  const h = hashString(seed)
  const cx = 820 + (h % 220)
  const cy = 170 + ((h >> 3) % 50)
  const r = 128 + ((h >> 6) % 36)
  const lift = ((h >> 9) % 40) - 20
  const style = { '--cg': hue.soft, '--cgd': hue.softDark } as React.CSSProperties
  const ground = 'fill-[var(--cg)] dark:fill-[var(--cgd)]'
  return (
    <svg
      viewBox="0 0 1200 180"
      preserveAspectRatio="xMaxYMid slice"
      // Rings stay on the side opposite the tile, including in RTL.
      className="block h-full w-full rtl:-scale-x-100"
      style={style}
      aria-hidden
    >
      <rect width="1200" height="180" className={ground} />
      <circle cx={cx} cy={cy} r={r} fill={hue.solid} />
      <circle cx={cx} cy={cy} r={Math.round(r * 0.61)} className={ground} />
      <circle cx={cx} cy={cy} r={Math.round(r * 0.35)} fill={hue.mid} />
      <path
        d={`M0 ${140 + lift / 2} C 200 ${100 + lift}, 380 ${170 - lift / 2}, 620 ${120 + lift / 2} S 860 ${60 - lift / 2}, 1200 96`}
        fill="none"
        stroke={hue.deep}
        strokeWidth="2"
        opacity="0.45"
      />
      <path
        d={`M0 ${160 + lift / 2} C 220 ${120 + lift}, 400 ${190 - lift / 2}, 640 ${140 + lift / 2} S 880 ${80 - lift / 2}, 1200 116`}
        fill="none"
        stroke={hue.deep}
        strokeWidth="2"
        opacity="0.25"
      />
    </svg>
  )
}

/** Short relative time ("2 h ago") in the interface language. */
function formatRelativeShort(timestamp: number, language: string): string {
  const diffSec = Math.round((timestamp - Date.now()) / 1000)
  const abs = Math.abs(diffSec)
  const rtf = new Intl.RelativeTimeFormat(language, { numeric: 'auto', style: 'short' })
  if (abs < 60) return rtf.format(0, 'second')
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour')
  if (abs < 86400 * 7) return rtf.format(Math.round(diffSec / 86400), 'day')
  if (abs < 86400 * 30) return rtf.format(Math.round(diffSec / (86400 * 7)), 'week')
  if (abs < 86400 * 365) return rtf.format(Math.round(diffSec / (86400 * 30)), 'month')
  return rtf.format(Math.round(diffSec / (86400 * 365)), 'year')
}

/** Content width of the shared frame (1232 px minus the 56 px gutters on each side). */
const NOTEBOOK_FRAME_CLASS = 'mx-auto w-full max-w-[1120px]'

export function HomeClient({
  initialNotes,
  initialSettings,
  initialLayoutMode = 'list',
  initialNotebookView = null,
}: HomeClientProps) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const { t, language } = useLanguage()

  const [notes, setNotes] = useState<Note[]>(initialNotes ?? [])
  const [editingNote, setEditingNote] = useState<{ note: Note } | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [notebookSuggestion, setNotebookSuggestion] = useState<{
    noteId: string
    content: string
  } | null>(null)
  const [batchOrganizationOpen, setBatchOrganizationOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyNote, setHistoryNote] = useState<Note | null>(null)
  const [isCreating, startCreating] = useTransition()
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest')
  const [showInlineSearch, setShowInlineSearch] = useState(false)
  const [inlineSearchQuery, setInlineSearchQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const inlineSearchRef = useRef<HTMLInputElement>(null)
  const focusSearchOnCloseRef = useRef(false)
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const notesRef = useRef(notes)
  notesRef.current = notes
  const {
    labels,
    notebooks,
    refreshNotebooks,
    moveNoteToNotebookOptimistic,
    updateNotebook,
    setNotebookView,
    trashNotebook,
  } = useNotebooks()
  const labelsRef = useRef(labels)
  labelsRef.current = labels
  const initialNotesRef = useRef(initialNotes)
  initialNotesRef.current = initialNotes
  const { setControls } = useEditorUI()

  const [summaryDialogOpen, setSummaryDialogOpen] = useState(false)
  const [createSubNotebookOpen, setCreateSubNotebookOpen] = useState(false)
  const [organizeNotebookOpen, setOrganizeNotebookOpen] = useState(false)
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])
  const [isTagsExpanded, setIsTagsExpanded] = useState(false)
  const [tagFiltersOpen, setTagFiltersOpen] = useState(false)
  const [tagSearchQuery, setTagSearchQuery] = useState('')
  const [addPropertyOpen, setAddPropertyOpen] = useState(false)
  const [isEnablingStructured, setIsEnablingStructured] = useState(false)
  const [showStructuredWizard, setShowStructuredWizard] = useState(false)
  const [showNotebookSite, setShowNotebookSite] = useState(false)
  const [showNotebookSlides, setShowNotebookSlides] = useState(false)
  const [aiMenuOpen, setAiMenuOpen] = useState(false)
  const aiMenuRef = useRef<HTMLDivElement>(null)
  const [showStudyPlanner, setShowStudyPlanner] = useState(false)
  const [showOrganizer, setShowOrganizer] = useState(false)
  const [notePendingDelete, setNotePendingDelete] = useState<Note | null>(null)
  const [selectedInboxIds, setSelectedInboxIds] = useState<Set<string>>(() => new Set())
  const [inboxSelecting, setInboxSelecting] = useState(false)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkTrashOpen, setBulkTrashOpen] = useState(false)
  const [viewSheetOpen, setViewSheetOpen] = useState(false)
  const [renameNotebookOpen, setRenameNotebookOpen] = useState(false)
  const [trashNotebookOpen, setTrashNotebookOpen] = useState(false)

  const handleExportCSV = useCallback(() => {
    if (!searchParams.get('notebook')) return
    window.open(`/api/notebooks/csv?notebookId=${searchParams.get('notebook')}`, '_blank')
  }, [searchParams])

  const handleImportCSV = useCallback(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.csv'
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      const text = await file.text()
      const res = await fetch(`/api/notebooks/csv?notebookId=${searchParams.get('notebook')}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notebookId: searchParams.get('notebook'), csvData: text }),
      })
      const data = await res.json()
      if (res.ok) {
        toast.success(t('dataManagement.importExternal.success', { count: data.created }))
        window.location.reload()
      } else {
        toast.error(data.errorKey ? t(data.errorKey) : data.error || t('general.error'))
      }
    }
    input.click()
  }, [searchParams, t])

  const notebookFilter = searchParams.get('notebook')
  const isInboxView =
    !notebookFilter && searchParams.get('shared') !== '1' && searchParams.get('reminders') !== '1'
  // A notebook keeps the display chosen for it. The others, and the inbox, share the one of the browser.
  const [browserLayout, setBrowserLayout] = useState<NotesLayoutMode>(initialLayoutMode)
  const openNotebook = notebooks.find((notebook) => notebook.id === notebookFilter)
  const notebookView = openNotebook ? openNotebook.viewMode : initialNotebookView
  const layoutMode: NotesLayoutMode = notebookFilter
    ? parseNotesLayoutMode(notebookView ?? browserLayout)
    : browserLayout === 'kanban'
      ? 'list'
      : browserLayout
  const setLayoutMode = useCallback(
    (mode: NotesLayoutMode) => {
      if (notebookFilter) setNotebookView(notebookFilter, mode)
      else setBrowserLayout(mode)
    },
    [notebookFilter, setNotebookView],
  )
  const schemaHook = useNotebookSchema(notebookFilter)
  const structuredModeActive = Boolean(notebookFilter && schemaHook.schema)
  const wantsStructuredView = Boolean(
    notebookFilter && (layoutMode === 'table' || layoutMode === 'kanban'),
  )
  const structuredViewMode: BootstrapStructuredTarget = layoutMode === 'kanban' ? 'kanban' : 'table'
  // Leaving the inbox ends selection mode.
  useEffect(() => {
    if (!isInboxView) setInboxSelecting(false)
  }, [isInboxView])

  useEffect(() => {
    const storedLayout = parseNotesLayoutMode(localStorage.getItem(NOTES_LAYOUT_STORAGE_KEY))
    if (storedLayout !== initialLayoutMode) {
      setBrowserLayout(storedLayout)
      setNotesLayoutPreference(storedLayout)
    }
  }, [initialLayoutMode])

  useEffect(() => {
    setNotesLayoutPreference(browserLayout)
  }, [browserLayout])

  useEffect(() => {
    const onLayoutChange = (e: Event) => {
      const detail = (e as CustomEvent<{ layout?: NotesLayoutMode }>).detail?.layout
      if (detail === 'grid' || detail === 'list' || detail === 'table' || detail === 'kanban') {
        setBrowserLayout(detail)
      }
    }
    window.addEventListener('memento-notes-layout-change', onLayoutChange)
    return () => window.removeEventListener('memento-notes-layout-change', onLayoutChange)
  }, [])

  // Selecting a notebook or the inbox in the sidebar closes the full-screen editor.
  // forceList is kept in the URL to tell "list" from "dashboard".
  // With openNote, the note was opened from this list: keep it open.
  useEffect(() => {
    if (searchParams.get('forceList') === '1' && !searchParams.get('openNote')) {
      setEditingNote(null)
    }
  }, [searchParams])

  const retryLoadRef = useRef<() => void>(() => {})
  const fetchNotesForCurrentView = useCallback(
    async (options?: { silent?: boolean }) => {
      const search = searchParams.get('search')?.trim() || null
      const labelFilter = searchParams.get('labels')?.split(',').filter(Boolean) || []
      const colorFilter = searchParams.get('color')
      const notebook = searchParams.get('notebook')
      const sharedOnly = searchParams.get('shared') === '1'
      const remindersOnly = searchParams.get('reminders') === '1'

      if (!options?.silent) {
        setIsLoading(true)
      }

      try {
        let allNotes = search
          ? await searchNotes(search, true, notebook || undefined)
          : await getAllNotes(false, notebook || undefined)

        if (sharedOnly) {
          allNotes = allNotes.filter((note: Note) => note._isShared)
        } else if (remindersOnly) {
          allNotes = allNotes.filter((note: Note) => note.reminder !== null)
        } else if (!notebook && !search) {
          allNotes = allNotes.filter((note: Note) => !note.notebookId && !note._isShared)
        }

        if (labelFilter.length > 0) {
          allNotes = allNotes.filter((note: Note) =>
            labelFilter.every((label: string) => note.labels?.includes(label)),
          )
        }

        if (colorFilter) {
          const labelNamesWithColor = labelsRef.current
            .filter((label) => label.color === colorFilter)
            .map((label) => label.name)
          allNotes = allNotes.filter((note: Note) =>
            note.labels?.some((label: string) => labelNamesWithColor.includes(label)),
          )
        }

        setNotes((prev) => {
          const localSizeMap = new Map(prev.map((n) => [n.id, n.size]))
          return allNotes.map((n) => ({ ...n, size: localSizeMap.get(n.id) ?? n.size }))
        })
        toast.dismiss('notes-load-error')
      } catch (error) {
        console.error('Failed to load notes:', error)
        // Never leave the notes of the previous view under the title of this one.
        if (!options?.silent) {
          setNotes([])
        }
        if (!notifyNewVersion(error, t)) {
          toast.error(t('general.error'), {
            id: 'notes-load-error',
            duration: Infinity,
            action: { label: t('general.tryAgain'), onClick: () => retryLoadRef.current() },
          })
        }
      } finally {
        setIsLoading(false)
      }
    },
    [searchParams, t],
  )
  retryLoadRef.current = () => {
    void fetchNotesForCurrentView()
  }

  const filterNotesForCurrentView = useCallback(
    (source: Note[]) => {
      const notebook = searchParams.get('notebook')
      const sharedOnly = searchParams.get('shared') === '1'
      const remindersOnly = searchParams.get('reminders') === '1'

      if (notebook) {
        return source.filter((n) => n.notebookId === notebook && !n._isShared)
      }
      if (sharedOnly) {
        return source.filter((n) => n._isShared)
      }
      if (remindersOnly) {
        return source.filter((n) => n.reminder !== null)
      }
      return source.filter((n) => !n.notebookId && !n._isShared)
    },
    [searchParams],
  )

  const handleNoteCreated = useCallback(
    (note: Note) => {
      const search = searchParams.get('search')?.trim() || null
      if (search) {
        void fetchNotesForCurrentView({ silent: true })
        emitNoteChange({ type: 'created', note })
        return
      }

      setNotes((prevNotes) => {
        if (prevNotes.some((n) => n.id === note.id)) return prevNotes

        const notebookFilter = searchParams.get('notebook')
        const labelFilter = searchParams.get('labels')?.split(',').filter(Boolean) || []
        const colorFilter = searchParams.get('color')

        if (notebookFilter && note.notebookId !== notebookFilter) return prevNotes
        if (!notebookFilter && note.notebookId) return prevNotes

        if (labelFilter.length > 0) {
          const noteLabels = note.labels || []
          if (!noteLabels.some((label: string) => labelFilter.includes(label))) return prevNotes
        }

        if (colorFilter) {
          const labelNamesWithColor = labels
            .filter((label: any) => label.color === colorFilter)
            .map((label: any) => label.name)
          const noteLabels = note.labels || []
          if (!noteLabels.some((label: string) => labelNamesWithColor.includes(label)))
            return prevNotes
        }

        const isPinned = note.isPinned || false
        const pinnedNotes = prevNotes.filter((n) => n.isPinned)
        const unpinnedNotes = prevNotes.filter((n) => !n.isPinned)

        if (isPinned) {
          return [note, ...pinnedNotes, ...unpinnedNotes]
        } else {
          return [...pinnedNotes, note, ...unpinnedNotes]
        }
      })
      emitNoteChange({ type: 'created', note })

      if (!note.notebookId) {
        if (countPlainWords(note.content || '') >= 20) {
          setNotebookSuggestion({ noteId: note.id, content: note.content || '' })
        }
      }
    },
    [searchParams, labels, fetchNotesForCurrentView],
  )

  // Always fetch fresh from server — avoids stale state after a save regardless of
  // whether the notes list has re-fetched yet.
  const handleOpenNoteFresh = useCallback(
    async (noteId: string) => {
      const params = new URLSearchParams(searchParams.toString())
      params.set('openNote', noteId)
      router.replace(`/home?${params.toString()}`, { scroll: false })
      const note = await getNoteById(noteId)
      if (note) setEditingNote({ note })
    },
    [router, searchParams],
  )

  /** `fromUrlRequest`: the note was asked for by `?new=1`; once created, the URL points at it (`openNote`). */
  const handleAddNote = (fromUrlRequest = false) => {
    startCreating(async () => {
      try {
        const newNote = await createNote({
          content: '',
          type: 'richtext',
          title: undefined,
          notebookId: notebookFilter || undefined,
          skipRevalidation: true,
        })
        if (!newNote) return
        handleNoteCreated(newNote)
        markFreshNote(newNote.id)
        setEditingNote({ note: newNote })
        if (fromUrlRequest) {
          // Same URL as any opened note: the editor stays (a URL without `openNote` closes it) and the sidebar highlights it.
          const params = new URLSearchParams(window.location.search)
          params.delete('new')
          params.set('openNote', newNote.id)
          router.replace(`/home?${params}`, { scroll: false })
        }
      } catch {
        toast.error(t('notes.createFailed'))
        if (fromUrlRequest) {
          const params = new URLSearchParams(window.location.search)
          params.delete('new')
          router.replace(params.size ? `/home?${params}` : '/home', { scroll: false })
        }
      }
    })
  }

  // `?new=1` (mobile bottom bar "+", "+" of a notebook in the sidebar): create a note once;
  // the parameter is replaced by `openNote` when it exists.
  const newNoteRequestedRef = useRef(false)
  useEffect(() => {
    if (searchParams.get('new') !== '1') {
      // The parameter is gone: the next "new" request (sidebar "+" of a notebook, bottom bar) may fire again.
      newNoteRequestedRef.current = false
      return
    }
    if (newNoteRequestedRef.current) return
    newNoteRequestedRef.current = true
    handleAddNote(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const handleAddNoteWithProperties = (prefill: Record<string, unknown>) => {
    startCreating(async () => {
      try {
        const newNote = await createNote({
          content: '',
          type: 'richtext',
          title: undefined,
          notebookId: notebookFilter || undefined,
          skipRevalidation: true,
        })
        if (!newNote) return
        if (Object.keys(prefill).length > 0) {
          await fetch(`/api/notes/${newNote.id}/properties`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ properties: prefill }),
          })
          schemaHook.patchNoteValuesLocal(newNote.id, prefill)
        }
        handleNoteCreated(newNote)
        setEditingNote({ note: newNote })
      } catch {
        toast.error(t('notes.createFailed'))
      }
    })
  }

  const structuredFieldLabels = useMemo(
    () => ({
      statusName: t('structuredViews.wizard.fields.status.name'),
      statusOptions: t('structuredViews.wizard.fields.status.options')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    }),
    [t],
  )

  const structuredBootstrapActions = useMemo(
    () => ({
      getSchema: () => schemaHook.schema,
      enableStructuredMode: schemaHook.enableStructuredMode,
      addProperty: schemaHook.addProperty,
      setKanbanGroupProperty: schemaHook.setKanbanGroupProperty,
    }),
    [schemaHook],
  )

  const handleEnableStructured = useCallback(
    async (target: BootstrapStructuredTarget) => {
      if (!notebookFilter) return
      setIsEnablingStructured(true)
      try {
        await bootstrapStructuredNotebook(target, structuredFieldLabels, structuredBootstrapActions)
        await schemaHook.reload()
        setLayoutMode(target)
        toast.success(t('structuredViews.intro.enabledSuccess'))
      } catch {
        toast.error(t('structuredViews.enableFailed'))
      } finally {
        setIsEnablingStructured(false)
      }
    },
    [
      notebookFilter,
      structuredFieldLabels,
      structuredBootstrapActions,
      schemaHook,
      setLayoutMode,
      t,
    ],
  )

  const handleQuickAddKanbanStatus = useCallback(async () => {
    try {
      await ensureKanbanStatusField(structuredFieldLabels, structuredBootstrapActions)
      await schemaHook.reload()
    } catch {
      toast.error(t('structuredViews.enableFailed'))
    }
  }, [structuredFieldLabels, structuredBootstrapActions, schemaHook, t])

  const selectLayoutMode = useCallback(
    (mode: NotesLayoutMode) => {
      if (mode === 'gallery') return
      // "Table" covers both displays of the table (rows, kanban): keep the one in use.
      setLayoutMode(mode === 'table' && layoutMode === 'kanban' ? 'kanban' : mode)
    },
    [layoutMode, setLayoutMode],
  )

  const showStructuredIntro = wantsStructuredView && !structuredModeActive && !schemaHook.loading
  const showStructuredDataView = wantsStructuredView && structuredModeActive && schemaHook.schema
  const showStructuredLoading = wantsStructuredView && schemaHook.loading

  const classicLayoutMode: NotesClassicLayoutMode = isClassicLayoutMode(layoutMode)
    ? layoutMode
    : 'list'

  const handleOpenHistory = useCallback((note: Note) => {
    setHistoryNote(note)
    setHistoryOpen(true)
  }, [])

  const handleEnableHistory = useCallback(async (noteId: string) => {
    await enableNoteHistory(noteId)
    setNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, historyEnabled: true } : n)))
    setEditingNote((prev) =>
      prev?.note.id === noteId ? { ...prev, note: { ...prev.note, historyEnabled: true } } : prev,
    )
    setHistoryNote((prev) => (prev?.id === noteId ? { ...prev, historyEnabled: true } : prev))
  }, [])

  const handleHistoryRestored = useCallback((restored: Note) => {
    setNotes((prev) => prev.map((n) => (n.id === restored.id ? { ...n, ...restored } : n)))
    setEditingNote((prev) => (prev?.note.id === restored.id ? { ...prev, note: restored } : prev))
    setHistoryNote((prev) => (prev?.id === restored.id ? { ...prev, ...restored } : prev))
  }, [])

  const patchNoteInList = useCallback((noteId: string, patch: Partial<Note>) => {
    setNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, ...patch } : n)))
  }, [])

  const removeNoteFromList = useCallback((noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId))
    setEditingNote((prev) => (prev?.note.id === noteId ? null : prev))
  }, [])

  const noteVisibleInCurrentView = useCallback(
    (note: Pick<Note, 'notebookId' | '_isShared'>) => {
      const notebook = searchParams.get('notebook')
      const sharedOnly = searchParams.get('shared') === '1'
      if (sharedOnly) return !!note._isShared
      if (notebook) return note.notebookId === notebook && !note._isShared
      return !note.notebookId && !note._isShared
    },
    [searchParams],
  )

  const handleTogglePin = useCallback(
    async (note: Note) => {
      const nextPinned = !note.isPinned
      patchNoteInList(note.id, { isPinned: nextPinned })
      emitNoteChange({ type: 'updated', note: { ...note, isPinned: nextPinned } })
      try {
        await togglePin(note.id, nextPinned, { skipRevalidation: true })
      } catch {
        patchNoteInList(note.id, { isPinned: !nextPinned })
        emitNoteChange({ type: 'updated', note: { ...note, isPinned: !nextPinned } })
        toast.error(t('general.error'))
      }
    },
    [patchNoteInList, t],
  )

  const handleDeleteNoteFromList = useCallback((note: Note) => {
    setNotePendingDelete(note)
  }, [])

  const confirmDeleteNoteFromList = useCallback(async () => {
    const note = notePendingDelete
    if (!note) return
    setNotePendingDelete(null)
    removeNoteFromList(note.id)
    emitNoteChange({ type: 'deleted', noteId: note.id, notebookId: note.notebookId })
    try {
      await deleteNote(note.id, { skipRevalidation: true })
      showNoteTrashedToast(note, t, () => setNotes((prev) => [note, ...prev]))
    } catch {
      setNotes((prev) => [note, ...prev])
      emitNoteChange({ type: 'created', note })
      toast.error(t('general.error'))
    }
  }, [notePendingDelete, removeNoteFromList, t])

  const handleArchiveNoteFromList = useCallback(
    async (note: Note) => {
      const nextArchived = !note.isArchived
      if (nextArchived) removeNoteFromList(note.id)
      else patchNoteInList(note.id, { isArchived: nextArchived })
      emitNoteChange({ type: 'updated', note: { ...note, isArchived: nextArchived } })
      try {
        await toggleArchive(note.id, nextArchived, { skipRevalidation: true })
        toast.success(nextArchived ? t('notes.archived') : t('notes.unarchived'))
      } catch {
        if (nextArchived) setNotes((prev) => [note, ...prev])
        else patchNoteInList(note.id, { isArchived: !nextArchived })
        toast.error(t('general.error'))
      }
    },
    [patchNoteInList, removeNoteFromList, t],
  )

  const handleMoveNoteToNotebook = useCallback(
    async (note: Note, notebookId: string | null) => {
      const moved = { ...note, notebookId }
      if (noteVisibleInCurrentView(moved)) {
        patchNoteInList(note.id, { notebookId })
      } else {
        removeNoteFromList(note.id)
      }
      emitNoteChange({ type: 'updated', note: moved })
      try {
        await updateNote(note.id, { notebookId }, { skipRevalidation: true })
        toast.success(t('notebookSuggestion.movedToNotebook'))
      } catch {
        if (noteVisibleInCurrentView(note)) {
          patchNoteInList(note.id, { notebookId: note.notebookId ?? null })
        } else {
          setNotes((prev) => [note, ...prev])
        }
        toast.error(t('general.error'))
      }
    },
    [noteVisibleInCurrentView, patchNoteInList, removeNoteFromList, t],
  )

  const handleToggleInboxSelect = useCallback((id: string) => {
    setSelectedInboxIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const handleBulkMoveInbox = useCallback(
    async (notebookId: string) => {
      const moved = notes.filter((n) => selectedInboxIds.has(n.id))
      const ids = moved.map((n) => n.id)
      if (ids.length === 0) return
      setBulkBusy(true)
      for (const note of moved) {
        removeNoteFromList(note.id)
        emitNoteChange({ type: 'updated', note: { ...note, notebookId } })
      }
      setSelectedInboxIds(new Set())
      try {
        await bulkMoveNotes(ids, notebookId, { skipRevalidation: true })
        toast.success(t('notes.bulkMovedToast', { count: ids.length }))
        refreshNotebooks()
      } catch {
        setNotes((prev) => [...moved, ...prev])
        toast.error(t('general.error'))
      } finally {
        setBulkBusy(false)
      }
    },
    [notes, selectedInboxIds, removeNoteFromList, refreshNotebooks, t],
  )

  const confirmBulkTrashInbox = useCallback(async () => {
    const moved = notes.filter((n) => selectedInboxIds.has(n.id))
    const ids = moved.map((n) => n.id)
    setBulkTrashOpen(false)
    if (ids.length === 0) return
    setBulkBusy(true)
    for (const note of moved) {
      removeNoteFromList(note.id)
      emitNoteChange({ type: 'deleted', noteId: note.id, notebookId: note.notebookId })
    }
    setSelectedInboxIds(new Set())
    try {
      await bulkTrashNotes(ids, { skipRevalidation: true })
      showNotesTrashedToast(moved, t, () => {
        setNotes((prev) => [...moved, ...prev])
      })
      refreshNotebooks()
    } catch {
      setNotes((prev) => [...moved, ...prev])
      for (const note of moved) {
        emitNoteChange({ type: 'created', note })
      }
      toast.error(t('general.error'))
    } finally {
      setBulkBusy(false)
    }
  }, [notes, selectedInboxIds, removeNoteFromList, refreshNotebooks, t])

  const handleNoteContentPatch = useCallback((noteId: string, patch: Partial<Note>) => {
    setNotes((prev) => {
      const next = prev.map((n) => (n.id === noteId ? { ...n, ...patch } : n))
      const updated = next.find((n) => n.id === noteId)
      if (updated) emitNoteChange({ type: 'updated', note: updated })
      return next
    })
  }, [])

  const handleNoteIllustrationGenerated = useCallback(
    async (noteId: string) => {
      const fresh = await getNoteById(noteId)
      if (!fresh) return
      patchNoteInList(noteId, fresh)
      emitNoteChange({ type: 'updated', note: fresh })
    },
    [patchNoteInList],
  )

  const handleNoteIllustrationDeleted = useCallback(
    (noteId: string) => {
      patchNoteInList(noteId, { illustrationSvg: null })
      setNotes((prev) => {
        const updated = prev.find((n) => n.id === noteId)
        if (updated)
          emitNoteChange({ type: 'updated', note: { ...updated, illustrationSvg: null } })
        return prev
      })
    },
    [patchNoteInList],
  )

  // Listen to changes made elsewhere (history enabled from the editor, etc.)
  useEffect(() => {
    const onNoteChange = (e: Event) => {
      const detail = (e as CustomEvent<NoteChangeEvent>).detail
      if (!detail) return
      if (detail.type === 'updated') {
        const updated = detail.note
        // Moved to another notebook, archived or trashed from elsewhere (sidebar, editor header):
        // it no longer belongs to this list. The open editor is left alone (its own header follows).
        // Only a plain notebook or inbox list is decided by the notebook: search, label, colour,
        // reminder and shared views are filtered on something else.
        const plainList =
          !searchParams.get('search') &&
          !searchParams.get('labels') &&
          !searchParams.get('color') &&
          searchParams.get('shared') !== '1' &&
          searchParams.get('reminders') !== '1'
        const leftThisView =
          Boolean(updated.isArchived) ||
          Boolean((updated as { trashedAt?: unknown }).trashedAt) ||
          (plainList &&
            updated.notebookId !== undefined &&
            (updated.notebookId ?? null) !== (searchParams.get('notebook') ?? null))
        if (leftThisView) {
          setNotes((prev) =>
            prev.some((n) => n.id === updated.id) ? prev.filter((n) => n.id !== updated.id) : prev,
          )
        } else {
          patchNoteInList(updated.id, updated)
        }
        // The open note follows pin and notebook changes made outside the editor (never its text).
        setEditingNote((prev) => {
          if (!prev || prev.note.id !== updated.id) return prev
          const notebookId = updated.notebookId ?? null
          const isPinned =
            typeof updated.isPinned === 'boolean' ? updated.isPinned : prev.note.isPinned
          if ((prev.note.notebookId ?? null) === notebookId && prev.note.isPinned === isPinned)
            return prev
          return { ...prev, note: { ...prev.note, notebookId, isPinned } }
        })
      } else if (detail.type === 'deleted') {
        removeNoteFromList(detail.noteId)
      } else if (detail.type === 'created' && detail.note) {
        setNotes((prev) => {
          if (prev.some((n) => n.id === detail.note.id)) return prev
          if (filterNotesForCurrentView([detail.note]).length === 0) return prev
          return [detail.note, ...prev]
        })
      }
    }
    window.addEventListener(NOTE_CHANGE_EVENT, onNoteChange)
    return () => window.removeEventListener(NOTE_CHANGE_EVENT, onNoteChange)
  }, [patchNoteInList, filterNotesForCurrentView, searchParams])

  const handleGridReorder = useCallback(
    async (orderedIds: string[]) => {
      setSortOrder('manual')
      setNotes((prev) => {
        const orderMap = new Map(orderedIds.map((id, index) => [id, index]))
        return prev.map((n) => (orderMap.has(n.id) ? { ...n, order: orderMap.get(n.id)! } : n))
      })
      try {
        await updateFullOrderWithoutRevalidation(orderedIds)
      } catch {
        toast.error(t('general.error'))
      }
    },
    [t],
  )

  // Keep openNote in the URL while the editor is open, so the sidebar can highlight the note.
  useEffect(() => {
    const openNoteId = searchParams.get('openNote')
    if (!openNoteId) {
      setEditingNote(null)
      return
    }

    let cancelled = false
    const run = async () => {
      // Always fetch fresh data from DB to avoid showing stale content after a save.
      // notesRef.current can be stale if the notes list hasn't re-fetched yet when the
      // user closes and re-opens the note quickly after saving.
      const note = await getNoteById(openNoteId)
      if (cancelled) return
      if (!note) {
        // Deleted elsewhere, or no longer shared: back to the list, without its tab.
        closeNoteTab(openNoteId)
        toast.error(t('noteTabs.unavailable'))
        const params = new URLSearchParams(searchParams.toString())
        params.delete('openNote')
        router.replace(params.size ? `/home?${params}` : '/home', { scroll: false })
        return
      }
      setEditingNote((prev) => {
        if (prev?.note.id === note.id) return { ...prev, note }
        return { note }
      })
    }
    run()
    return () => {
      cancelled = true
    }
  }, [searchParams])

  useEffect(() => {
    const handler = (e: Event) => {
      const { name } = (e as CustomEvent).detail
      const removeLabel = (note: Note) => {
        const currentLabels = note.labels || []
        const updated = currentLabels.filter((l) => l.toLowerCase() !== name.toLowerCase())
        if (updated.length === currentLabels.length) return note
        return { ...note, labels: updated.length > 0 ? updated : null }
      }
      setNotes((prev) => prev.map(removeLabel))
    }
    window.addEventListener('label-deleted', handler)
    return () => window.removeEventListener('label-deleted', handler)
  }, [])

  useEffect(() => {
    const search = searchParams.get('search')?.trim() || null
    const labelFilter = searchParams.get('labels')?.split(',').filter(Boolean) || []
    const colorFilter = searchParams.get('color')
    const notebook = searchParams.get('notebook')
    const sharedOnly = searchParams.get('shared') === '1'
    const remindersOnly = searchParams.get('reminders') === '1'
    const hasActiveFilter = !!(
      search ||
      labelFilter.length > 0 ||
      colorFilter ||
      sharedOnly ||
      remindersOnly
    )

    if (hasActiveFilter || notebook) {
      void fetchNotesForCurrentView()
      return
    }

    const initial = initialNotesRef.current
    if (!initial) {
      // The dashboard needs no list; any other view opened without one loads it here.
      if (!isDashboardHomeRoute('/home', searchParams)) void fetchNotesForCurrentView()
      return
    }

    const filtered = filterNotesForCurrentView(initial)
    setNotes((prev) => {
      const localSizeMap = new Map(prev.map((n) => [n.id, n.size]))
      return filtered.map((n) => ({ ...n, size: localSizeMap.get(n.id) ?? n.size }))
    })
  }, [searchParams, fetchNotesForCurrentView, filterNotesForCurrentView])

  const currentNotebook = notebooks.find((n: any) => n.id === searchParams.get('notebook'))

  const notebookPath = useMemo(() => {
    if (!currentNotebook) return []
    const trail: any[] = []
    let current: any = currentNotebook
    while (current) {
      trail.unshift(current)
      if (!current.parentId) break
      const parent = notebooks.find((nb: any) => nb.id === current.parentId)
      if (!parent) break
      current = parent
    }
    return trail
  }, [currentNotebook, notebooks])

  const availableTags = useMemo(() => {
    const tagsMap = new Map<string, { id: string; name: string; type?: string }>()
    const carnetNotes = notes
    carnetNotes.forEach((note) => {
      ;(note.labels || []).forEach((labelName) => {
        if (!tagsMap.has(labelName)) {
          const labelObj = labels.find((l: any) => l.name === labelName)
          tagsMap.set(labelName, {
            id: labelObj?.id || labelName,
            name: labelName,
            type: labelObj?.type,
          })
        }
      })
    })
    return Array.from(tagsMap.values()).sort((a, b) => {
      if (a.type === 'ai' && b.type !== 'ai') return -1
      if (a.type !== 'ai' && b.type === 'ai') return 1
      return a.name.localeCompare(b.name)
    })
  }, [notes, labels])

  const visibleTags = useMemo(() => {
    if (!tagFiltersOpen) return availableTags.filter((tag) => selectedTagIds.includes(tag.id))
    let filtered = availableTags
    if (tagSearchQuery) {
      filtered = availableTags.filter((t) =>
        t.name.toLowerCase().includes(tagSearchQuery.toLowerCase()),
      )
    } else if (!isTagsExpanded) {
      filtered = availableTags.slice(0, 10)
      selectedTagIds.forEach((id) => {
        if (!filtered.find((t) => t.id === id)) {
          const tag = availableTags.find((t) => t.id === id)
          if (tag) filtered.push(tag)
        }
      })
    }
    return filtered
  }, [availableTags, isTagsExpanded, tagSearchQuery, selectedTagIds, tagFiltersOpen])

  const toggleTag = useCallback((tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    )
  }, [])

  useEffect(() => {
    setControls({
      openNoteComposer: () => handleAddNote(),
    })
    return () => setControls(null)
  }, [setControls])

  // Apply sort order to notes
  const sortedNotes = useMemo(() => {
    const seen = new Set<string>()
    let sorted = notes.filter((n) => {
      if (seen.has(n.id)) return false
      seen.add(n.id)
      return true
    })
    if (sortOrder === 'newest')
      sorted.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    if (sortOrder === 'oldest')
      sorted.sort((a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime())
    if (sortOrder === 'alpha') sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''))
    if (sortOrder === 'manual') sorted.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))

    if (selectedTagIds.length > 0) {
      const selectedNames = selectedTagIds
        .map((id) => availableTags.find((t) => t.id === id)?.name)
        .filter(Boolean) as string[]
      sorted = sorted.filter((note) =>
        selectedNames.every((name) => (note.labels || []).includes(name)),
      )
    }

    return sorted
  }, [notes, sortOrder, selectedTagIds, availableTags])

  const sortedPinnedNotes = useMemo(() => {
    return sortedNotes.filter((n) => n.isPinned)
  }, [sortedNotes])

  const handleSelectAllInbox = useCallback(() => {
    setSelectedInboxIds(new Set(sortedNotes.map((n) => n.id)))
  }, [sortedNotes])

  const handleDeselectAllInbox = useCallback(() => {
    setSelectedInboxIds(new Set())
  }, [])

  useEffect(() => {
    if (!isInboxView) {
      setSelectedInboxIds(new Set())
      return
    }
    setSelectedInboxIds((prev) => {
      if (prev.size === 0) return prev
      const valid = new Set(sortedNotes.map((n) => n.id))
      const next = new Set([...prev].filter((id) => valid.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [isInboxView, sortedNotes])

  const sortLabels: Record<SortOrder, string> = {
    newest: t('sidebar.sortNewest'),
    oldest: t('sidebar.sortOldest'),
    alpha: t('sidebar.sortAlpha'),
    manual: t('sidebar.sortManual'),
  }

  // ── Notebook and list views ──
  const hydrated = useHydrated()
  const notebookHue = currentNotebook ? getNotebookHue(currentNotebook) : INBOX_HUE
  const subNotebooks = useMemo(
    () =>
      currentNotebook
        ? notebooks
            .filter((nb: any) => nb.parentId === currentNotebook.id && !nb.trashedAt)
            .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
        : [],
    [currentNotebook, notebooks],
  )
  /** Last visible change: the most recent note, otherwise the notebook itself. */
  const lastModifiedAt = useMemo(() => {
    let latest = 0
    for (const n of notes) {
      const ts = new Date(n.updatedAt).getTime()
      if (ts > latest) latest = ts
    }
    if (!latest && currentNotebook?.updatedAt)
      latest = new Date(currentNotebook.updatedAt).getTime()
    return latest || null
  }, [notes, currentNotebook])
  const noteCountLabel = (count: number) =>
    count === 1
      ? t('notebookView.noteCountOne')
      : t('notebookView.noteCount', { count: count.toLocaleString(language) })
  const metaParts: string[] = []
  if (!isLoading) {
    if (notes.length > 0) metaParts.push(noteCountLabel(notes.length))
    if (subNotebooks.length > 0) {
      metaParts.push(
        subNotebooks.length === 1
          ? t('notebookView.subNotebookCountOne')
          : t('notebookView.subNotebookCount', {
              count: subNotebooks.length.toLocaleString(language),
            }),
      )
    }
    if (currentNotebook && hydrated && lastModifiedAt) {
      metaParts.push(
        t('notebookView.modifiedAgo', { time: formatRelativeShort(lastModifiedAt, language) }),
      )
    }
  }
  const showListDisplay = layoutMode === 'list' && !isLoading && sortedNotes.length > 0
  // Gallery: date sections only when the order is chronological.
  const groupByDate = sortOrder === 'newest' || sortOrder === 'oldest'
  const { readingPane, density, setDensity, setReadingPane } = useListPreferences()
  // One width for the whole page: the title, the toolbar and the content (list, gallery, table,
  // reading pane) start and end on the same edges, so switching views never moves anything.
  // Day headings and the reading pane stick right under the sticky toolbar: expose its height.
  const listScrollRef = useRef<HTMLDivElement>(null)
  const toolbarStickyRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const bar = toolbarStickyRef.current
    const scroller = listScrollRef.current
    if (!bar || !scroller || typeof ResizeObserver === 'undefined') return
    const apply = () => scroller.style.setProperty('--list-sticky-top', `${bar.offsetHeight}px`)
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(bar)
    return () => ro.disconnect()
  })
  // One "Table" tab: in a notebook, the kanban is a display of the table, chosen inside it.
  const viewOptions: { mode: NotesLayoutMode; icon: LucideIcon; label: string; hint: string }[] = [
    {
      mode: 'list',
      icon: List,
      label: t('notebookView.viewList'),
      hint: t('notes.layoutListTitle'),
    },
    {
      mode: 'grid',
      icon: LayoutGrid,
      label: t('notebookView.viewGallery'),
      hint: t('notes.layoutGridTitle'),
    },
    {
      mode: 'table',
      icon: Table,
      label: t('notebookView.viewTable'),
      hint: notebookFilter ? t('structuredViews.viewTableHint') : t('notes.layoutTableTitle'),
    },
  ]
  const activeViewTab: NotesLayoutMode = layoutMode === 'kanban' ? 'table' : layoutMode
  const activeViewOption = viewOptions.find((o) => o.mode === activeViewTab) ?? viewOptions[0]
  const hasSubNotebooks = subNotebooks.length > 0
  const currentHueKey = notebookHue.key
  const handleRenameNotebook = useCallback(
    async (name: string) => {
      if (!currentNotebook) return
      try {
        await updateNotebook(currentNotebook.id, { name })
      } catch {
        toast.error(t('general.error'))
      }
    },
    [currentNotebook, updateNotebook, t],
  )
  const handleSetNotebookColor = useCallback(
    async (hueKey: string) => {
      if (!currentNotebook) return
      try {
        await updateNotebook(currentNotebook.id, { color: hueKey })
      } catch {
        toast.error(t('general.error'))
      }
    },
    [currentNotebook, updateNotebook, t],
  )
  const handleTrashNotebook = useCallback(async () => {
    if (!currentNotebook) return
    try {
      await trashNotebook(currentNotebook.id)
      router.push('/home')
    } catch {
      toast.error(t('general.error'))
    }
  }, [currentNotebook, trashNotebook, router, t])
  const showNotebookAiActions = Boolean(notebookFilter && initialSettings.aiAssistantEnabled)
  const showInboxReorganize = isInboxView && sortedNotes.length > 1
  const canSearchInView = Boolean(notebookFilter || searchParams.get('search'))
  const canSelectInbox = isInboxView && sortedNotes.length > 1
  const hasMoreActions = canSearchInView || canSelectInbox || Boolean(notebookFilter)
  const emptyStateText = currentNotebook
    ? t('notebookView.emptyNotebook')
    : searchParams.get('shared') === '1'
      ? t('notebookView.emptyShared')
      : searchParams.get('reminders') === '1'
        ? t('notebookView.emptyReminders')
        : isInboxView
          ? t('notebookView.emptyInbox')
          : t('notes.emptyState')

  const handleEditorClose = useCallback(() => {
    setEditingNote(null)
    const from = searchParams.get('from')
    // Opened from the dashboard (compare, link, note click): go back there, not to the notebook list.
    if (from === 'dashboard' || searchParams.get('peekNote')) {
      router.replace('/home', { scroll: false })
      return
    }
    if (from === 'journal') {
      router.replace('/journal')
      return
    }
    const params = new URLSearchParams(searchParams.toString())
    params.delete('openNote')
    params.delete('peekNote')
    params.delete('from')
    const qs = params.toString()
    router.replace(qs ? `/home?${qs}` : '/home', { scroll: false })
    if (from === 'search') {
      void import('@/lib/search/restore-search').then(({ requestSearchRestore }) => {
        requestSearchRestore()
      })
    }
  }, [router, searchParams])

  const handleEmptyNoteDiscarded = useCallback((noteId: string) => {
    forgetFreshNote(noteId)
    setNotes((prev) => prev.filter((n) => n.id !== noteId))
    // The note no longer exists: out of "Recent", the sidebar tree and previous/next too.
    removeRecentNote(noteId)
    emitNoteChange({ type: 'deleted', noteId })
  }, [])

  const handleNoteSaved = useCallback((savedNote: Note) => {
    setNotes((prev) => prev.map((n) => (n.id === savedNote.id ? { ...n, ...savedNote } : n)))
    setEditingNote((prev) => (prev?.note.id === savedNote.id ? { ...prev, note: savedNote } : prev))
    emitNoteChange({ type: 'updated', note: savedNote })
  }, [])

  // Show dashboard when no active filter/view params
  const showDashboard = !editingNote && isDashboardHomeRoute('/home', searchParams)

  const handleDashboardNoteSelect = useCallback(
    (noteId: string, notebookId: string | null, peekNoteId?: string | null) => {
      const params = new URLSearchParams()
      params.set('openNote', noteId)
      params.set('from', 'dashboard')
      // With the split preview, do not open the notebooks panel: it eats the width of both notes.
      if (notebookId && !peekNoteId) params.set('notebook', notebookId)
      if (peekNoteId && peekNoteId !== noteId) params.set('peekNote', peekNoteId)
      router.push(`/home?${params.toString()}`)
    },
    [router],
  )

  return (
    <div
      className={cn(
        'flex w-full min-h-0 flex-1 flex-col',
        // Notebook / list view: the canvas starts with the banner, with no top margin.
        editingNote ? 'h-full overflow-hidden' : showDashboard ? 'gap-3 py-1' : 'min-h-0',
      )}
    >
      {editingNote ? (
        <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
          <NoteTabs activeNoteId={searchParams.get('openNote') ?? editingNote.note.id} />
          <div className="flex min-h-0 w-full flex-1 overflow-hidden">
            <NoteEditor
              // One editor per note: switching notes saves the previous one and resets undo history.
              key={editingNote.note.id}
              onDiscardedIfEmpty={
                isFreshNote(editingNote.note.id) ? handleEmptyNoteDiscarded : undefined
              }
              note={editingNote.note}
              onClose={handleEditorClose}
              onNoteSaved={handleNoteSaved}
              fullPage
            />
          </div>
        </div>
      ) : showDashboard ? (
        <DashboardView onNoteSelect={handleDashboardNoteSelect} />
      ) : (
        <div
          ref={listScrollRef}
          data-list-canvas
          className="@container/canvas flex min-h-0 flex-1 flex-col overflow-y-auto bg-background"
        >
          {/* Notebook banner: composition generated in the notebook's hue, full width */}
          {notebookFilter && (
            <div className="h-[120px] w-full shrink-0 overflow-hidden bg-surface-subtle md:h-[180px]">
              {currentNotebook && <NotebookBanner seed={currentNotebook.id} hue={notebookHue} />}
            </div>
          )}

          {/* Header: tile, breadcrumb, actions, serif title, meta.
              Above the banner: in RTL the mirrored banner (a transformed SVG) would paint over the tile. */}
          <header
            className={cn(
              'relative z-10 px-5 sm:px-8 lg:px-14',
              !notebookFilter && 'pt-10 sm:pt-14',
            )}
          >
            <div className={NOTEBOOK_FRAME_CLASS}>
              <div className="w-full">
                {/* Notebook not loaded yet: keep the space, without a placeholder title */}
                {notebookFilter && !currentNotebook ? (
                  <div aria-hidden className="-mt-7 md:-mt-9">
                    <Skeleton className="size-14 rounded-[14px] border-4 border-background md:size-[72px] md:rounded-[18px]" />
                    <Skeleton className="mt-4 h-12 w-64 max-w-full md:mt-[18px] md:h-14" />
                  </div>
                ) : currentNotebook ? (
                  <div className="-mt-7 flex flex-wrap items-end gap-x-4 gap-y-3 md:-mt-9 md:gap-x-5">
                    <NotebookTile
                      name={currentNotebook.name}
                      hue={notebookHue}
                      size={56}
                      className="border-4 border-background md:hidden"
                    />
                    <NotebookTile
                      name={currentNotebook.name}
                      hue={notebookHue}
                      size={72}
                      className="hidden border-4 border-background md:flex"
                    />
                    <nav
                      aria-label={t('notebookView.breadcrumb')}
                      className="flex min-w-[140px] flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 pb-0.5 text-[13px] text-muted-foreground"
                    >
                      <span>{t('nav.notebooks')}</span>
                      {notebookPath.slice(0, -1).map((nb: any) => (
                        <React.Fragment key={nb.id}>
                          <ChevronRight
                            size={12}
                            className="shrink-0 text-faint-foreground rtl:rotate-180"
                            aria-hidden
                          />
                          <Link
                            href={`/home?notebook=${encodeURIComponent(nb.id)}&forceList=1`}
                            className="min-w-0 max-w-full rounded-sm text-start break-words [overflow-wrap:anywhere] transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:inline-flex max-md:min-h-11 max-md:min-w-11 max-md:items-center"
                            dir="auto"
                          >
                            {nb.name}
                          </Link>
                        </React.Fragment>
                      ))}
                    </nav>
                    {/* On phones, the "+" of the bottom bar already creates a note */}
                    <div className="hidden shrink-0 items-center gap-2 pb-1 md:flex">
                      <Button
                        variant="ink"
                        onClick={() => handleAddNote()}
                        disabled={isCreating}
                        className="h-[34px] px-3.5"
                      >
                        <Plus className="size-3.5" />
                        {t('notes.newNote')}
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div
                  className={cn(
                    !currentNotebook && 'flex flex-wrap items-end justify-between gap-x-4 gap-y-3',
                    notebookFilter && !currentNotebook && 'hidden',
                  )}
                >
                  <h1
                    className={cn(
                      // As wide as its text: a Latin title stays on the start side in a right-to-left interface.
                      'w-fit min-w-0 max-w-full break-words font-serif text-[44px] font-normal leading-[1.02] tracking-[-0.025em] text-foreground [overflow-wrap:anywhere] sm:text-[56px]',
                      currentNotebook && 'mt-4 md:mt-[18px]',
                    )}
                    dir="auto"
                  >
                    {currentNotebook
                      ? currentNotebook.name
                      : searchParams.get('shared') === '1'
                        ? t('sidebar.sharedWithMe')
                        : searchParams.get('reminders') === '1'
                          ? t('sidebar.reminders')
                          : isInboxView
                            ? t('sidebar.inbox')
                            : t('notes.title')}
                  </h1>
                  {!currentNotebook && (
                    <Button
                      variant="ink"
                      onClick={() => handleAddNote()}
                      disabled={isCreating}
                      className="mb-1.5 hidden h-[34px] px-3.5 md:inline-flex"
                    >
                      <Plus className="size-3.5" />
                      {t('notes.newNote')}
                    </Button>
                  )}
                </div>
                <p
                  className="mt-2.5 min-h-[18px] font-mono text-xs tabular-nums text-muted-foreground"
                  aria-live="polite"
                >
                  {metaParts.join(' · ')}
                </p>

                {/* Sub-notebooks: cards with a thumbnail in their own hue */}
                {subNotebooks.length > 0 && (
                  <nav
                    aria-label={t('notebookView.subNotebooks')}
                    // Phone: scrolling row; wider: grid of 2 then 3 columns.
                    className="-mx-5 mt-7 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 [&::-webkit-scrollbar]:hidden @min-[520px]/canvas:mx-0 @min-[520px]/canvas:grid @min-[520px]/canvas:grid-cols-2 @min-[520px]/canvas:gap-3.5 @min-[520px]/canvas:overflow-visible @min-[520px]/canvas:px-0 @min-[520px]/canvas:pb-0 @min-[860px]/canvas:grid-cols-3"
                  >
                    {subNotebooks.map((nb: any) => (
                      <Link
                        key={nb.id}
                        href={`/home?notebook=${encodeURIComponent(nb.id)}&forceList=1`}
                        className="flex w-[216px] min-w-0 shrink-0 items-center gap-3.5 rounded-[14px] border border-border bg-card p-3.5 @min-[520px]/canvas:w-auto transition-[border-color,box-shadow] duration-150 hover:border-foreground/15 hover:shadow-warm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                      >
                        <span className="size-12 shrink-0 overflow-hidden rounded-[10px]">
                          <GeneratedCover square seed={`thumb:${nb.id}`} hue={getNotebookHue(nb)} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className="block truncate text-sm font-medium text-foreground"
                            dir="auto"
                          >
                            {nb.name}
                          </span>
                          {typeof nb.notesCount === 'number' && (
                            <span className="block text-xs tabular-nums text-muted-foreground">
                              {noteCountLabel(nb.notesCount)}
                            </span>
                          )}
                        </span>
                      </Link>
                    ))}
                    <button
                      type="button"
                      onClick={() => setCreateSubNotebookOpen(true)}
                      className="flex shrink-0 items-center justify-center gap-2 rounded-[14px] border border-dashed @min-[520px]/canvas:min-h-[78px] border-foreground/20 p-3.5 text-[13px] text-muted-foreground transition-colors duration-150 hover:border-foreground/35 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                    >
                      <Plus size={14} aria-hidden />
                      {t('notebookView.newSubNotebookShort')}
                    </button>
                  </nav>
                )}
              </div>
            </div>
          </header>

          {/* Barre d'outils : vues, filtre, tri, IA, "…" — collante */}
          <div
            ref={toolbarStickyRef}
            className="sticky top-0 z-20 mt-8 bg-background px-5 sm:px-8 md:mt-9 lg:px-14"
          >
            <div className={NOTEBOOK_FRAME_CLASS}>
              <div className="w-full">
                <div
                  role="toolbar"
                  aria-label={t('notebookView.toolbar')}
                  className="flex min-h-[52px] min-w-0 items-center gap-1.5 overflow-x-auto border-b border-border py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {/* Phone: a single "View" button opens a sheet (views, density, sort) */}
                  <Button
                    variant="ghost"
                    onClick={() => setViewSheetOpen(true)}
                    aria-haspopup="dialog"
                    aria-label={`${t('notebookView.viewButton')} : ${activeViewOption.label}`}
                    className="min-h-11 shrink-0 gap-2 px-3 text-body-ink md:hidden"
                  >
                    <SlidersHorizontal className="size-4" aria-hidden />
                    <span>{t('notebookView.viewButton')}</span>
                    <span className="text-muted-foreground">{activeViewOption.label}</span>
                  </Button>

                  {/* Views: segmented control */}
                  <div
                    role="radiogroup"
                    aria-label={t('notebookView.views')}
                    className="hidden shrink-0 items-center gap-0.5 rounded-[10px] bg-muted p-[3px] md:flex"
                  >
                    {viewOptions.map(({ mode, icon: ViewIcon, label, hint }) => {
                      const active = activeViewTab === mode
                      return (
                        <button
                          key={mode}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={label}
                          title={hint}
                          onClick={() => selectLayoutMode(mode)}
                          className={cn(
                            'flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none @min-[640px]/canvas:px-3',
                            active
                              ? 'bg-card font-medium text-foreground shadow-[0_1px_2px_rgb(36_30_24/0.08)]'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <ViewIcon size={14} aria-hidden className="@min-[640px]/canvas:hidden" />
                          <span className="hidden @min-[640px]/canvas:inline">{label}</span>
                        </button>
                      )
                    })}
                  </div>

                  {isInboxView && inboxSelecting && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-pressed
                      className="max-md:min-h-11"
                      onClick={() => {
                        handleDeselectAllInbox()
                        setInboxSelecting(false)
                      }}
                    >
                      <X className="text-muted-foreground" />
                      <span>{t('general.cancel')}</span>
                    </Button>
                  )}

                  {/* Search within the view (⌘K covers global search) */}
                  {(notebookFilter || searchParams.get('search')) && showInlineSearch && (
                    <div className="flex h-7 min-w-0 shrink items-center gap-1.5 rounded-md bg-muted px-2 ring-ring/50 has-[input:focus-visible]:ring-2 max-md:h-11">
                      {isSearching ? (
                        <Loader2
                          size={14}
                          className="shrink-0 animate-spin text-muted-foreground"
                        />
                      ) : (
                        <Search size={14} className="shrink-0 text-muted-foreground" />
                      )}
                      <input
                        ref={inlineSearchRef}
                        autoFocus
                        type="text"
                        value={inlineSearchQuery}
                        aria-label={t('search.placeholder')}
                        onChange={(e) => {
                          const q = e.target.value
                          setInlineSearchQuery(q)
                          setIsSearching(true)
                          if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
                          searchDebounceRef.current = setTimeout(() => {
                            const params = new URLSearchParams(searchParams.toString())
                            if (q.trim()) {
                              params.set('search', q)
                            } else {
                              params.delete('search')
                            }
                            router.push(`/home?${params.toString()}`)
                            setIsSearching(false)
                          }, 300)
                        }}
                        onBlur={() => {
                          if (!inlineSearchQuery) {
                            setShowInlineSearch(false)
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
                            setShowInlineSearch(false)
                            setInlineSearchQuery('')
                            setIsSearching(false)
                            const params = new URLSearchParams(searchParams.toString())
                            params.delete('search')
                            router.push(`/home?${params.toString()}`)
                          }
                        }}
                        placeholder={t('search.placeholder')}
                        // The container carries the focus halo (the global :focus-visible rule is unlayered).
                        style={{ outline: 'none' }}
                        className="w-28 min-w-0 bg-transparent text-[13px] text-foreground placeholder:text-faint-foreground sm:w-44"
                      />
                      {inlineSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
                            setShowInlineSearch(false)
                            setInlineSearchQuery('')
                            setIsSearching(false)
                            const params = new URLSearchParams(searchParams.toString())
                            params.delete('search')
                            router.push(`/home?${params.toString()}`)
                          }}
                          className="flex shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground max-md:size-11"
                          aria-label={t('general.clear')}
                          title={t('general.clear')}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  )}

                  <div className="ms-auto flex shrink-0 items-center gap-1">
                    {/* List display: density, reading pane (on phones, density is in the "View" sheet) */}
                    {showListDisplay && (
                      <div className="me-1 flex items-center gap-0.5 max-md:hidden">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-pressed={density === 'compact'}
                          title={t('notebookView.densityCompact')}
                          aria-label={t('notebookView.densityCompact')}
                          onClick={() =>
                            setDensity(density === 'compact' ? 'comfortable' : 'compact')
                          }
                          className={cn(
                            'size-8 text-body-ink',
                            density === 'compact' && 'bg-accent text-foreground',
                            readingPane && '@min-[1000px]/canvas:hidden',
                          )}
                        >
                          <AlignJustify />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-pressed={readingPane}
                          title={t('notebookView.readingPane')}
                          aria-label={t('notebookView.readingPane')}
                          onClick={() => setReadingPane(!readingPane)}
                          className={cn(
                            'hidden size-8 text-body-ink @min-[1000px]/canvas:inline-flex',
                            readingPane && 'bg-accent text-foreground',
                          )}
                        >
                          <PanelRight />
                        </Button>
                      </div>
                    )}
                    {availableTags.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-expanded={tagFiltersOpen}
                        aria-controls="note-tag-filters"
                        onClick={() => setTagFiltersOpen((open) => !open)}
                        className={cn(
                          'h-8 text-body-ink max-md:h-11 max-md:min-w-11',
                          (tagFiltersOpen || selectedTagIds.length > 0) &&
                            'bg-accent text-foreground',
                        )}
                        title={t('labels.filterButton')}
                        aria-label={t('labels.filterButton')}
                      >
                        <ListFilter className="size-3.5" />
                        <span className="hidden @min-[560px]/canvas:inline">
                          {t('labels.filterButton')}
                        </span>
                        {selectedTagIds.length > 0 && (
                          <span className="rounded bg-foreground px-1.5 font-mono text-xs tabular-nums text-background">
                            {selectedTagIds.length.toLocaleString(language)}
                          </span>
                        )}
                      </Button>
                    )}

                    {/* Tri : petit menu */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          title={t('sidebar.sortOrder')}
                          aria-label={`${t('sidebar.sortOrder')} : ${sortLabels[sortOrder]}`}
                          className="h-8 text-body-ink data-[state=open]:bg-accent max-md:hidden"
                        >
                          <ArrowUpDown className="size-3.5 @min-[700px]/canvas:hidden" />
                          <span className="hidden @min-[700px]/canvas:inline">
                            {sortLabels[sortOrder]}
                          </span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-44">
                        <DropdownMenuLabel>{t('sidebar.sortOrder')}</DropdownMenuLabel>
                        <DropdownMenuRadioGroup
                          value={sortOrder}
                          onValueChange={(v) => setSortOrder(v as SortOrder)}
                        >
                          {(Object.keys(sortLabels) as SortOrder[]).map((key) => (
                            <DropdownMenuRadioItem key={key} value={key}>
                              {sortLabels[key]}
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>

                    {/* Publish the notebook as a website (not an AI action: separate button) */}
                    {notebookFilter && currentNotebook && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowNotebookSite(true)}
                        className="h-8 text-body-ink max-md:hidden"
                        title={t('notebookSite.headerButtonTitle')}
                        aria-label={t('notebookSite.headerButtonTitle')}
                      >
                        <Globe className="size-3.5" />
                        <span className="hidden @min-[760px]/canvas:inline">
                          {t('notebookSite.headerButton')}
                        </span>
                      </Button>
                    )}

                    {/* Notebook AI: "Summarize" directly, the other actions in the menu */}
                    {showNotebookAiActions && (
                      <div
                        ref={aiMenuRef}
                        className="ms-1 hidden shrink-0 items-center rounded-full border border-ai/20 bg-ai-soft text-ai md:flex"
                      >
                        <button
                          type="button"
                          onClick={() => setSummaryDialogOpen(true)}
                          className="flex h-8 items-center gap-1.5 rounded-s-full ps-3 pe-2 text-[13px] font-medium transition-colors duration-150 hover:bg-ai/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                          aria-label={t('notebookView.summarize')}
                          title={t('notebookView.summarize')}
                        >
                          <Sparkles size={13} aria-hidden />
                          <span className="hidden @min-[600px]/canvas:inline">
                            {t('notebookView.summarize')}
                          </span>
                        </button>
                        <span className="h-4 w-px bg-ai/20" aria-hidden />
                        <DropdownMenu open={aiMenuOpen} onOpenChange={setAiMenuOpen}>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="flex h-8 items-center rounded-e-full ps-1.5 pe-2.5 transition-colors duration-150 hover:bg-ai/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-ai/10 motion-reduce:transition-none"
                              aria-label={t('notebookView.aiActions')}
                              title={t('notebookView.aiActions')}
                            >
                              <ChevronDown size={14} aria-hidden />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem onSelect={() => setSummaryDialogOpen(true)}>
                              <FileText className="text-muted-foreground" />
                              {t('notebook.summary')}
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setShowStudyPlanner(true)}>
                              <CalendarDays className="text-muted-foreground" />
                              {t('wizard.studyPlanner')}
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setOrganizeNotebookOpen(true)}>
                              <FolderTree className="text-muted-foreground" />
                              {t('notebook.tidy')}
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setShowNotebookSlides(true)}>
                              <Presentation className="text-muted-foreground" />
                              {t('notebook.slides')}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    )}

                    {/* Inbox: a single AI action, without menu */}
                    {showInboxReorganize && (
                      <Button
                        variant="ai"
                        onClick={() => setBatchOrganizationOpen(true)}
                        className="ms-1 h-8 px-3 max-md:h-11 max-md:min-w-11"
                        title={t('notes.reorganize')}
                        aria-label={t('notes.reorganize')}
                      >
                        <Wand2 className="size-3.5" />
                        <span className="hidden @min-[600px]/canvas:inline">
                          {t('notes.reorganize')}
                        </span>
                      </Button>
                    )}

                    {/* "…": search, selection, sub-notebook, fields, import / export */}
                    {hasMoreActions && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-8 text-body-ink data-[state=open]:bg-accent max-md:size-11"
                            aria-label={t('notebookView.moreActions')}
                            title={t('notebookView.moreActions')}
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          className="w-56 max-md:w-64 max-md:[&_[role^=menuitem]]:min-h-11"
                          onCloseAutoFocus={(e) => {
                            // The search field keeps the focus instead of the "…" button.
                            if (focusSearchOnCloseRef.current) {
                              e.preventDefault()
                              focusSearchOnCloseRef.current = false
                              setTimeout(() => inlineSearchRef.current?.focus(), 0)
                            }
                          }}
                        >
                          {/* Same notebook actions as the sidebar menu (new note, sub-notebook, rename, colour, delete) */}
                          {currentNotebook && (
                            <>
                              <DropdownMenuItem
                                onSelect={() => handleAddNote()}
                                disabled={isCreating}
                              >
                                <FilePlus className="text-muted-foreground" />
                                {t('notes.newNote')}
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setCreateSubNotebookOpen(true)}>
                                <FolderPlus className="text-muted-foreground" />
                                {t('sidebar.newSubNotebook')}
                              </DropdownMenuItem>
                            </>
                          )}
                          {canSearchInView && (
                            <DropdownMenuItem
                              onSelect={() => {
                                focusSearchOnCloseRef.current = true
                                setShowInlineSearch(true)
                              }}
                            >
                              <Search className="text-muted-foreground" />
                              {t('notes.search')}
                            </DropdownMenuItem>
                          )}
                          {canSelectInbox && (
                            <DropdownMenuItem
                              onSelect={() => {
                                if (inboxSelecting) handleDeselectAllInbox()
                                setInboxSelecting((v) => !v)
                              }}
                            >
                              {inboxSelecting ? (
                                <X className="text-muted-foreground" />
                              ) : (
                                <CheckSquare className="text-muted-foreground" />
                              )}
                              {inboxSelecting ? t('general.cancel') : t('general.select')}
                            </DropdownMenuItem>
                          )}
                          {currentNotebook && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => setRenameNotebookOpen(true)}>
                                <Pencil className="text-muted-foreground" />
                                {t('sidebar.renameNotebook')}
                              </DropdownMenuItem>
                              <DropdownMenuSub>
                                <DropdownMenuSubTrigger>
                                  <Palette className="text-muted-foreground" />
                                  {t('shell.notebookColor')}
                                </DropdownMenuSubTrigger>
                                <DropdownMenuSubContent className="min-w-40">
                                  <DropdownMenuRadioGroup
                                    value={currentHueKey}
                                    onValueChange={(key) => void handleSetNotebookColor(key)}
                                  >
                                    {NOTEBOOK_HUES.map((h) => (
                                      <DropdownMenuRadioItem key={h.key} value={h.key}>
                                        <span
                                          aria-hidden
                                          className="size-3 shrink-0 rounded-full"
                                          style={{ background: h.solid }}
                                        />
                                        {t(`shell.hue.${h.key}`)}
                                      </DropdownMenuRadioItem>
                                    ))}
                                  </DropdownMenuRadioGroup>
                                </DropdownMenuSubContent>
                              </DropdownMenuSub>
                              {structuredModeActive && (
                                <DropdownMenuItem onSelect={() => setAddPropertyOpen(true)}>
                                  <Plus className="text-muted-foreground" />
                                  {t('structuredViews.addProperty')}
                                </DropdownMenuItem>
                              )}
                            </>
                          )}
                          {/* Phone: "Publish" and the AI actions move into this menu */}
                          {currentNotebook && (
                            <>
                              <DropdownMenuSeparator className="md:hidden" />
                              <DropdownMenuItem
                                className="md:hidden"
                                onSelect={() => setShowNotebookSite(true)}
                              >
                                <Globe className="text-muted-foreground" />
                                {t('notebookSite.headerButtonTitle')}
                              </DropdownMenuItem>
                              {showNotebookAiActions && (
                                <>
                                  <DropdownMenuItem
                                    className="md:hidden"
                                    onSelect={() => setSummaryDialogOpen(true)}
                                  >
                                    <Sparkles className="text-ai" />
                                    {t('notebookView.summarize')}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    className="md:hidden"
                                    onSelect={() => setShowStudyPlanner(true)}
                                  >
                                    <CalendarDays className="text-muted-foreground" />
                                    {t('wizard.studyPlanner')}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    className="md:hidden"
                                    onSelect={() => setOrganizeNotebookOpen(true)}
                                  >
                                    <FolderTree className="text-muted-foreground" />
                                    {t('notebook.tidy')}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    className="md:hidden"
                                    onSelect={() => setShowNotebookSlides(true)}
                                  >
                                    <Presentation className="text-muted-foreground" />
                                    {t('notebook.slides')}
                                  </DropdownMenuItem>
                                </>
                              )}
                            </>
                          )}
                          {notebookFilter && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={handleImportCSV}>
                                <Upload className="text-muted-foreground" />
                                {t('structuredViews.importCsv')}
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={handleExportCSV}>
                                <Download className="text-muted-foreground" />
                                {t('structuredViews.exportCsv')}
                              </DropdownMenuItem>
                            </>
                          )}
                          {currentNotebook && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => setTrashNotebookOpen(true)}
                              >
                                <Trash2 />
                                {t('common.delete')}
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-8 lg:px-14">
            <div className={NOTEBOOK_FRAME_CLASS}>
              <div className="w-full">
                {/* Tag filters */}
                {availableTags.length > 0 && (
                  <div
                    id="note-tag-filters"
                    hidden={!tagFiltersOpen && selectedTagIds.length === 0}
                    className={cn(
                      'flex flex-wrap items-center gap-1.5 border-b border-border py-3',
                      !tagFiltersOpen && selectedTagIds.length === 0 && 'hidden',
                    )}
                  >
                    {tagFiltersOpen && availableTags.length > 10 && (
                      <input
                        type="text"
                        placeholder={t('labels.searchTags')}
                        aria-label={t('labels.searchTags')}
                        className="me-1 h-7 w-40 max-w-full rounded-md bg-muted px-2.5 text-[13px] text-foreground outline-none placeholder:text-faint-foreground focus-visible:ring-2 focus-visible:ring-ring"
                        value={tagSearchQuery}
                        onChange={(e) => setTagSearchQuery(e.target.value)}
                      />
                    )}
                    <AnimatePresence mode="popLayout" initial={false}>
                      {visibleTags.map((tag) => {
                        const isActive = selectedTagIds.includes(tag.id)
                        return (
                          <motion.button
                            layout
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.15, ease: 'easeOut' }}
                            key={tag.id}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => toggleTag(tag.id)}
                            className={cn(
                              'inline-flex max-w-full items-center gap-1 rounded-md px-2 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              isActive
                                ? 'bg-foreground text-background'
                                : 'bg-muted text-muted-foreground hover:text-foreground',
                            )}
                          >
                            {tag.type === 'ai' && (
                              <Sparkles
                                size={10}
                                className={cn('shrink-0', isActive ? 'text-background' : 'text-ai')}
                                aria-hidden
                              />
                            )}
                            <span className="break-words [overflow-wrap:anywhere]" dir="auto">
                              {tag.name}
                            </span>
                            {isActive && <X size={11} className="shrink-0" aria-hidden />}
                          </motion.button>
                        )
                      })}
                    </AnimatePresence>

                    {tagFiltersOpen && availableTags.length > 10 && !tagSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setIsTagsExpanded(!isTagsExpanded)}
                        className="rounded-md px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {isTagsExpanded ? t('labels.showLess') : t('labels.showMore')}
                      </button>
                    )}

                    {selectedTagIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedTagIds([])}
                        className="ms-auto rounded-md px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {t('labels.clearAll')}
                      </button>
                    )}
                  </div>
                )}

                {isInboxView && (
                  <div className="pt-4 empty:hidden">
                    <InboxTriageReview
                      refreshKey={notes.length}
                      onApplied={() => fetchNotesForCurrentView({ silent: true })}
                    />
                  </div>
                )}

                {isInboxView && inboxSelecting && notes.length > 0 && (
                  <div className="border-b border-border py-2">
                    <InboxBulkBar
                      totalCount={sortedNotes.length}
                      selectedCount={selectedInboxIds.size}
                      busy={bulkBusy}
                      onSelectAll={handleSelectAllInbox}
                      onDeselectAll={handleDeselectAllInbox}
                      onMove={(notebookId) => {
                        void handleBulkMoveInbox(notebookId)
                      }}
                      onTrash={() => setBulkTrashOpen(true)}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex-1 px-5 pb-16 pt-3 sm:px-8 sm:pb-20 lg:px-14">
            <div className={NOTEBOOK_FRAME_CLASS}>
              <div className="w-full">
                {isLoading || showStructuredLoading ? (
                  <NotesViewSkeleton layout={layoutMode} label={t('general.loading')} />
                ) : showStructuredIntro ? (
                  showStructuredWizard ? (
                    <StructuredViewsWizard
                      open={showStructuredWizard}
                      onClose={() => setShowStructuredWizard(false)}
                      onComplete={(view) => {
                        setShowStructuredWizard(false)
                        if (view !== 'gallery') setLayoutMode(view)
                        void schemaHook.reload()
                      }}
                      structuredModeActive={structuredModeActive}
                      enableStructuredMode={schemaHook.enableStructuredMode}
                      addProperty={schemaHook.addProperty}
                      setKanbanGroupProperty={schemaHook.setKanbanGroupProperty}
                      initialGoal={structuredViewMode === 'kanban' ? 'tasks' : undefined}
                    />
                  ) : (
                    <StructuredViewsIntro
                      target={structuredViewMode}
                      enabling={isEnablingStructured}
                      onEnable={() => void handleEnableStructured(structuredViewMode)}
                      onOpenWizard={() => setShowStructuredWizard(true)}
                    />
                  )
                ) : showStructuredDataView && schemaHook.schema && notebookFilter ? (
                  <div className="pt-3">
                    {/* The kanban is a display of the table, not a view of its own */}
                    <div
                      role="radiogroup"
                      aria-label={t('structuredViews.displayLabel')}
                      className="mb-3 inline-flex items-center gap-0.5 rounded-[10px] bg-muted p-[3px]"
                    >
                      {[
                        {
                          mode: 'table' as const,
                          icon: Rows3,
                          label: t('structuredViews.displayRows'),
                          hint: t('structuredViews.viewTableHint'),
                        },
                        {
                          mode: 'kanban' as const,
                          icon: Columns3,
                          label: t('structuredViews.displayKanban'),
                          hint: t('structuredViews.viewKanbanHint'),
                        },
                      ].map(({ mode, icon: ModeIcon, label, hint }) => {
                        const active = structuredViewMode === mode
                        return (
                          <button
                            key={mode}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            title={hint}
                            onClick={() => setLayoutMode(mode)}
                            className={cn(
                              'flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none max-md:h-11 max-md:px-3.5',
                              active
                                ? 'bg-card font-medium text-foreground shadow-[0_1px_2px_rgb(36_30_24/0.08)]'
                                : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            <ModeIcon size={14} aria-hidden />
                            {label}
                          </button>
                        )
                      })}
                    </div>
                    <StructuredViewsHelpBanner
                      notebookId={notebookFilter}
                      mode={structuredViewMode}
                    />
                    <StructuredViewsContainer
                      mode={structuredViewMode}
                      notes={sortedNotes}
                      schema={schemaHook.schema}
                      noteValues={schemaHook.noteValues}
                      notebookColor={currentNotebook?.color}
                      onOpen={(note) => handleOpenNoteFresh(note.id)}
                      onNoteValuesPatch={schemaHook.patchNoteValuesLocal}
                      onCreateNote={handleAddNoteWithProperties}
                      onSetKanbanGroupProperty={(id) => void schemaHook.setKanbanGroupProperty(id)}
                      onQuickAddKanbanStatus={() => void handleQuickAddKanbanStatus()}
                      onDeleteProperty={async (propertyId) => {
                        await schemaHook.deleteProperty(propertyId)
                        toast.success(t('structuredViews.deletePropertySuccess'))
                      }}
                    />
                  </div>
                ) : notes.length === 0 ? (
                  <div className="flex flex-col items-center px-4 py-24 text-center">
                    <p className="max-w-sm font-serif text-xl text-muted-foreground">
                      {emptyStateText}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-5 max-md:min-h-11"
                      onClick={() => handleAddNote()}
                      disabled={isCreating}
                    >
                      <Plus />
                      {t('notes.newNote')}
                    </Button>
                  </div>
                ) : sortedNotes.length === 0 ? (
                  <div className="flex flex-col items-center px-4 py-24 text-center">
                    <p className="max-w-sm font-serif text-xl text-muted-foreground">
                      {t('notebookView.noMatch')}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-5 max-md:min-h-11"
                      onClick={() => setSelectedTagIds([])}
                    >
                      <X />
                      {t('notebookView.clearFilters')}
                    </Button>
                  </div>
                ) : (
                  <div className={cn(classicLayoutMode === 'table' && 'pt-4')}>
                    <NotesListViews
                      notes={sortedNotes}
                      pinnedNotes={sortedPinnedNotes}
                      layoutMode={classicLayoutMode}
                      groupByDate={groupByDate}
                      // Inbox: every row would repeat "Inbox", already the page title.
                      showNotebook={
                        !notebookFilter && !(isInboxView && !searchParams.get('search'))
                      }
                      onOpen={(note) => handleOpenNoteFresh(note.id)}
                      onOpenHistory={handleOpenHistory}
                      onTogglePin={handleTogglePin}
                      onDeleteNote={handleDeleteNoteFromList}
                      onArchiveNote={handleArchiveNoteFromList}
                      onMoveToNotebook={handleMoveNoteToNotebook}
                      onNotePatch={handleNoteContentPatch}
                      onNoteIllustrationGenerated={handleNoteIllustrationGenerated}
                      onNoteIllustrationDeleted={handleNoteIllustrationDeleted}
                      onGridReorder={handleGridReorder}
                      selection={
                        isInboxView && inboxSelecting
                          ? {
                              selectedIds: selectedInboxIds,
                              onToggle: handleToggleInboxSelect,
                              onToggleAll:
                                selectedInboxIds.size === sortedNotes.length
                                  ? handleDeselectAllInbox
                                  : handleSelectAllInbox,
                              allSelected:
                                sortedNotes.length > 0 &&
                                selectedInboxIds.size === sortedNotes.length,
                            }
                          : undefined
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {notebookSuggestion && (
        <NotebookSuggestionToast
          noteId={notebookSuggestion.noteId}
          noteContent={notebookSuggestion.content}
          onDismiss={() => setNotebookSuggestion(null)}
          onMoveToNotebook={async (notebookId) => {
            const note = notes.find((n) => n.id === notebookSuggestion.noteId)
            if (note) {
              await handleMoveNoteToNotebook(note, notebookId)
            } else {
              await moveNoteToNotebookOptimistic(notebookSuggestion.noteId, notebookId)
            }
          }}
        />
      )}

      {batchOrganizationOpen && (
        <BatchOrganizationDialog
          open={batchOrganizationOpen}
          onOpenChange={setBatchOrganizationOpen}
          onNotesMoved={() => fetchNotesForCurrentView({ silent: true })}
        />
      )}

      <NoteHistoryModal
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        note={historyNote}
        enabled={!!historyNote?.historyEnabled}
        onEnableHistory={async () => {
          if (historyNote) await handleEnableHistory(historyNote.id)
        }}
        onRestored={handleHistoryRestored}
      />

      {searchParams.get('notebook') && (
        <NotebookSummaryDialog
          open={summaryDialogOpen}
          onOpenChange={setSummaryDialogOpen}
          notebookId={searchParams.get('notebook')}
          notebookName={currentNotebook?.name}
        />
      )}
      {searchParams.get('notebook') && (
        <CreateNotebookDialog
          open={createSubNotebookOpen}
          onOpenChange={setCreateSubNotebookOpen}
          parentNotebookId={searchParams.get('notebook')}
        />
      )}
      {currentNotebook && (
        <OrganizeNotebookDialog
          open={organizeNotebookOpen}
          onOpenChange={setOrganizeNotebookOpen}
          notebookId={currentNotebook.id}
          notebookName={currentNotebook.name}
          onDone={() => {
            refreshNotebooks()
          }}
          onChooseTags={() => {
            setOrganizeNotebookOpen(false)
            setShowOrganizer(true)
          }}
        />
      )}
      {notebookFilter && schemaHook.schema && (
        <AddPropertyDialog
          open={addPropertyOpen}
          onClose={() => setAddPropertyOpen(false)}
          onSubmit={async (name, type, options) => {
            await schemaHook.addProperty(name, type, options)
          }}
        />
      )}

      {showStudyPlanner && currentNotebook && (
        <StudyPlannerDialog
          notebookId={currentNotebook.id}
          notebookName={currentNotebook.name}
          onClose={() => setShowStudyPlanner(false)}
        />
      )}

      {showOrganizer && currentNotebook && (
        <NotebookOrganizerDialog
          notebookId={currentNotebook.id}
          notebookName={currentNotebook.name}
          onClose={() => setShowOrganizer(false)}
        />
      )}

      {showNotebookSite && currentNotebook && (
        <NotebookSiteDialog
          notebookId={currentNotebook.id}
          notebookName={currentNotebook.name}
          onClose={() => setShowNotebookSite(false)}
        />
      )}

      <NotebookViewSheet
        open={viewSheetOpen}
        onOpenChange={setViewSheetOpen}
        views={viewOptions.map(({ mode, icon, label }) => ({ value: mode, icon, label }))}
        view={activeViewTab}
        onViewChange={selectLayoutMode}
        densities={
          layoutMode === 'list'
            ? [
                {
                  value: 'comfortable' as const,
                  icon: Rows3,
                  label: t('notebookView.densityComfortable'),
                },
                {
                  value: 'compact' as const,
                  icon: AlignJustify,
                  label: t('notebookView.densityCompact'),
                },
              ]
            : undefined
        }
        density={density}
        onDensityChange={setDensity}
        sorts={(Object.keys(sortLabels) as SortOrder[]).map((key) => ({
          value: key,
          label: sortLabels[key],
        }))}
        sort={sortOrder}
        onSortChange={setSortOrder}
      />

      {currentNotebook && (
        <>
          <NotebookRenameDialog
            open={renameNotebookOpen}
            onOpenChange={setRenameNotebookOpen}
            currentName={currentNotebook.name}
            onRename={handleRenameNotebook}
          />
          <NotebookTrashDialog
            open={trashNotebookOpen}
            onOpenChange={setTrashNotebookOpen}
            hasSubNotebooks={hasSubNotebooks}
            onConfirm={handleTrashNotebook}
          />
        </>
      )}

      <ConfirmDeleteNoteDialog
        open={notePendingDelete != null || bulkTrashOpen}
        onOpenChange={(open) => {
          if (!open) {
            setNotePendingDelete(null)
            setBulkTrashOpen(false)
          }
        }}
        title={bulkTrashOpen ? t('notes.confirmBulkDeleteTitle') : undefined}
        description={bulkTrashOpen ? t('notes.confirmBulkDelete') : undefined}
        onConfirm={bulkTrashOpen ? confirmBulkTrashInbox : confirmDeleteNoteFromList}
      />

      {showNotebookSlides && currentNotebook && (
        <NotebookSlidesDialog
          notebookId={currentNotebook.id}
          notebookName={currentNotebook.name}
          onClose={() => setShowNotebookSlides(false)}
        />
      )}
    </div>
  )
}
