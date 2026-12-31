'use client'

import Link from 'next/link'
import { usePathname, useSearchParams, useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import {
  Settings,
  Plus,
  ChevronRight,
  Lock,
  Bot,
  Inbox,
  ArrowUpDown,
  Archive,
  CircleHelp,
  Trash2,
  User,
  LogOut,
  Shield,
  Users,
  AlarmClock,
  Moon,
  Sun,
  Pin,
  Sparkles,
  Search,
  CalendarDays,
  Waypoints,
  ListFilter,
  X,
  ChevronsDownUp,
  Check,
  Folder,
  FolderOpen,
  MoreHorizontal,
  GraduationCap,
  ListTodo,
  NotebookPen,
  FlaskConical,
  SquarePen,
} from 'lucide-react'
import { useSearchModal } from '@/context/search-modal-context'
import { useLanguage } from '@/lib/i18n'
import { usePlural } from '@/lib/i18n/use-plural'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { persistThemePreference } from '@/lib/apply-document-theme'
import { updateUserSettings } from '@/app/actions/user-settings'
import {
  getTrashCount,
  getInboxCount,
  getAcceptedSharedNotes,
  getPendingShareCount,
} from '@/app/actions/notes'
import { getDueFlashcardCount } from '@/app/actions/flashcards'
import { NOTE_CHANGE_EVENT } from '@/lib/note-change-sync'
import { useNotebooks } from '@/context/notebooks-context'
import { Notebook } from '@/lib/types'
import { toast } from 'sonner'
import { motion, AnimatePresence } from 'motion/react'
import { listAiCreatedNotebookIds } from '@/lib/ai-created-highlight'
import dynamic from 'next/dynamic'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useNewNoteHref } from '@/hooks/use-new-note-href'
import { performSignOut } from '@/lib/auth-client'
import { isDashboardHomeRoute } from '@/lib/dashboard/home-route'
import { getNotebookHue } from '@/lib/theme/notebook-colors'
import { openAssistant } from '@/lib/ai/assistant-availability'
import { saveBeforeLeavingNote } from '@/lib/navigation/leave-note'
import { useOpenNoteIds } from '@/lib/navigation/note-tabs'
import { NOTE_NAV_INDEX_KEY, useNoteNavIndex } from '@/lib/navigation/use-note-nav-index'
import { setNoteListsOwner } from '@/lib/navigation/note-list-store'
import { NOTE_DRAG_MIME, SidebarNoteRow, isNoteDrag } from '@/components/sidebar/note-row'
import { DemoNotice } from '@/components/sidebar/demo-notice'
import { NoteSections } from '@/components/sidebar/note-sections'
import { useSidebarNoteActions } from '@/components/sidebar/use-note-actions'
import { NotebookContextMenu } from '@/components/sidebar/notebook-menu'
import { NoteGroupRow } from '@/components/sidebar/note-group-row'
import {
  countEntryNotes,
  groupNotesByPrefix,
  type TreeEntry,
} from '@/components/sidebar/group-notes'
import { SidebarResizeHandle, useSidebarWidth } from '@/components/sidebar/resize-handle'
import {
  HUE_TINT_CLASS,
  TREE_CHEVRON_PX,
  TREE_FOLDER_GAP_PX,
  TREE_FOLDER_PX,
  TREE_INDENT_PX,
  TREE_PAD_PX,
  hueVars,
  treeGuideStart,
  treeLabelStart,
} from '@/components/sidebar/tree-metrics'
import { textDirection } from '@/lib/i18n/languages'

const CreateNotebookDialog = dynamic(
  () => import('./create-notebook-dialog').then((m) => ({ default: m.CreateNotebookDialog })),
  { ssr: false },
)
const AiNotebookWizard = dynamic(
  () => import('./wizard/ai-notebook-wizard').then((m) => ({ default: m.AiNotebookWizard })),
  { ssr: false },
)
const NotificationPanel = dynamic(
  () => import('./notification-panel').then((m) => ({ default: m.NotificationPanel })),
  { ssr: false },
)

type SortOrder = 'newest' | 'oldest' | 'alpha' | 'manual'

const NOTEBOOK_SORT_KEY = 'memento-sidebar-notebook-sort'
/** Notes listed under an expanded notebook before "Show N more" (which opens the notebook). */
const TREE_NOTE_LIMIT = 20
const EXPANDED_KEY = 'memento-sidebar-expanded'
/** "Group by prefix" switch ("0" = off, anything else = on). */
const GROUP_PREFIX_KEY = 'memento-sidebar-group-prefix'
/** Ids (notebook + prefix) of the groups folded by the user. */
const COLLAPSED_GROUPS_KEY = 'memento-sidebar-collapsed-groups'
/** "Labs" group open ("0") or folded (anything else, the default). */
const LABS_FOLD_KEY = 'memento-sidebar-fold-labs'

/* ──────────────────────────────────────────────
   Small building blocks
   ────────────────────────────────────────────── */

/** Count shown at the end of a row: monospace, tabular, quiet. */
function RowCount({ value, className }: { value: number; className?: string }) {
  const { language } = useLanguage()
  if (value <= 0) return null
  // The language's own digits (Persian ۷۱, not 71), like every other number of the interface.
  const fmt = new Intl.NumberFormat(language, { useGrouping: false })
  return (
    <span
      className={cn(
        'ms-2 shrink-0 font-mono text-xs tabular-nums text-muted-foreground',
        className,
      )}
    >
      {value > 999 ? `${fmt.format(999)}+` : fmt.format(value)}
    </span>
  )
}

type NavRowProps = {
  icon: React.ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>
  iconClassName?: string
  label: string
  /** Keyboard shortcut, shown at the end of the row on hover and keyboard focus. */
  shortcut?: string
  /** Set on a row that opens and closes the rows under it. */
  expanded?: boolean
  isActive: boolean
  href?: string
  onClick?: () => void
  count?: number
  countLabel?: string
  sub?: boolean
  /** When set, a note dragged from the sidebar can be dropped on this row. */
  onNoteDrop?: (noteId: string) => void
}

function NavRow({
  icon: Icon,
  iconClassName,
  label,
  shortcut,
  expanded,
  isActive,
  href,
  onClick,
  count,
  countLabel,
  sub,
  onNoteDrop,
}: NavRowProps) {
  const [dropOver, setDropOver] = useState(false)
  const dropProps = onNoteDrop
    ? {
        onDragOver: (e: React.DragEvent) => {
          if (!isNoteDrag(e)) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          setDropOver(true)
        },
        onDragLeave: (e: React.DragEvent) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return
          setDropOver(false)
        },
        onDrop: (e: React.DragEvent) => {
          if (!isNoteDrag(e)) return
          e.preventDefault()
          setDropOver(false)
          const id = e.dataTransfer.getData(NOTE_DRAG_MIME)
          if (id) onNoteDrop(id)
        },
      }
    : {}
  const className = cn(
    'group flex w-full items-center gap-2.5 rounded-lg text-start text-[13px] transition-colors duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    sub ? 'h-7 ps-[34px] pe-2.5 max-md:h-10' : 'h-7 pe-3 ps-2.5 max-md:h-11',
    isActive
      ? 'bg-shell-active font-medium text-foreground'
      : 'text-muted-foreground hover:bg-shell-hover hover:text-foreground',
    dropOver && 'ring-1 ring-inset ring-ring',
  )
  const content = (
    <>
      {!sub && (
        <Icon
          size={16}
          aria-hidden
          className={cn(
            'shrink-0',
            isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
            iconClassName,
          )}
        />
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut && (
        <kbd className="shrink-0 font-mono text-xs opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none max-md:hidden">
          {shortcut}
        </kbd>
      )}
      {expanded !== undefined && (
        <ChevronRight
          size={12}
          aria-hidden
          className={cn(
            'shrink-0 transition-transform duration-150 motion-reduce:transition-none rtl:-scale-x-100',
            expanded && 'rotate-90 rtl:-rotate-90',
          )}
        />
      )}
      {count !== undefined && (
        <span aria-label={countLabel}>
          <RowCount value={count} />
        </span>
      )}
    </>
  )
  if (href) {
    return (
      <Link
        href={href}
        onClick={onClick}
        aria-current={isActive ? 'page' : undefined}
        className={className}
        {...dropProps}
      >
        {content}
      </Link>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
      aria-expanded={expanded}
      className={className}
      {...dropProps}
    >
      {content}
    </button>
  )
}

/** Icon-only link of the sidebar footer: its name shows on hover AND on keyboard focus. */
function FooterIconLink({
  href,
  label,
  isActive = false,
  target,
  children,
}: {
  href: string
  label: string
  isActive?: boolean
  target?: '_blank'
  children: React.ReactNode
}) {
  return (
    <Tooltip delayDuration={300}>
      <TooltipTrigger asChild>
        <Link
          href={href}
          target={target}
          aria-label={label}
          aria-current={isActive ? 'page' : undefined}
          className={cn(
            'relative flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-shell-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10 max-md:w-10',
            isActive && 'bg-shell-active text-foreground',
          )}
        >
          {children}
        </Link>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}

/* ──────────────────────────────────────────────
   Notebook row
   ────────────────────────────────────────────── */

function NotebookRow({
  carnet,
  isActive,
  noteCount,
  onCarnetClick,
  onNewNote,
  onAddSubNotebook,
  onRename,
  onDelete,
  onTogglePin,
  onSetColor,
  isPinned,
  isAiCreated,
  level,
  parentId,
  isExpanded,
  toggleExpand,
  hasChildNotebooks,
  hasActiveDescendant,
}: {
  carnet: { id: string; name: string; isPrivate?: boolean; color?: string | null }
  isActive: boolean
  noteCount: number
  onSetColor: (hueKey: string) => void
  onCarnetClick: () => void
  /** New note in this notebook. */
  onNewNote: () => void
  onAddSubNotebook: () => void
  onRename: () => void
  onDelete: () => void
  onTogglePin: () => void
  isPinned: boolean
  /** Notebook created with the AI wizard (temporary marker) */
  isAiCreated?: boolean
  level: number
  parentId?: string | null
  isExpanded: boolean
  toggleExpand: () => void
  hasChildNotebooks?: boolean
  hasActiveDescendant?: boolean
}) {
  const { t, language } = useLanguage()
  const isRtl = textDirection(language) === 'rtl'
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    alignEnd?: boolean
  } | null>(null)
  const moreRef = useRef<HTMLButtonElement>(null)

  const hue = getNotebookHue(carnet)
  const FolderIcon = isExpanded && hasChildNotebooks ? FolderOpen : Folder
  const menuOpen = contextMenu !== null
  const actionClass =
    'flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-8 max-md:w-8'

  const openMenuAtButton = () => {
    const rect = moreRef.current?.getBoundingClientRect()
    if (!rect) return
    setContextMenu({ x: isRtl ? rect.right : rect.left, y: rect.bottom + 4, alignEnd: isRtl })
  }

  return (
    <>
      <div
        data-notebook-id={carnet.id}
        className={cn(
          'group relative flex h-8 items-center rounded-lg pe-1.5 transition-colors duration-150 motion-reduce:transition-none',
          isActive ? HUE_TINT_CLASS : menuOpen ? 'bg-shell-hover' : 'hover:bg-shell-hover',
        )}
        style={{
          paddingInlineStart: `${TREE_PAD_PX + level * TREE_INDENT_PX}px`,
          ...hueVars(hue.solid),
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setContextMenu({ x: e.clientX, y: e.clientY })
        }}
      >
        {hasChildNotebooks ? (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            onClick={(e) => {
              e.stopPropagation()
              toggleExpand()
            }}
            className="flex h-6 shrink-0 items-center justify-center rounded text-muted-foreground/80 transition-colors hover:text-foreground focus-visible:outline-none"
            style={{ width: TREE_CHEVRON_PX }}
          >
            <ChevronRight
              size={12}
              strokeWidth={2.25}
              className={cn(
                'transition-transform duration-150 motion-reduce:transition-none rtl:-scale-x-100',
                isExpanded && 'rotate-90 rtl:-rotate-90',
              )}
            />
          </button>
        ) : (
          <span className="shrink-0" style={{ width: TREE_CHEVRON_PX }} aria-hidden />
        )}

        <button
          type="button"
          onClick={onCarnetClick}
          onDoubleClick={(e) => {
            e.stopPropagation()
            onRename()
          }}
          onKeyDown={(e) => {
            if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
              e.preventDefault()
              const rect = e.currentTarget.getBoundingClientRect()
              setContextMenu({
                x: isRtl ? rect.right - 28 : rect.left + 28,
                y: rect.bottom - 4,
                alignEnd: isRtl,
              })
            }
          }}
          aria-current={isActive ? 'page' : undefined}
          aria-expanded={hasChildNotebooks ? isExpanded : undefined}
          data-tree-item="notebook"
          data-notebook-id={carnet.id}
          data-parent-id={parentId ?? undefined}
          data-expandable={hasChildNotebooks ? 'true' : undefined}
          title={isAiCreated ? t('sidebar.aiGeneratedNotebook') : undefined}
          className={cn(
            'flex h-full min-w-0 flex-1 items-center text-start text-[13.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring rounded-lg',
            isActive
              ? 'font-medium text-foreground'
              : level === 0
                ? 'text-foreground/90 group-hover:text-foreground'
                : 'text-foreground/75 group-hover:text-foreground',
          )}
          style={{ gap: TREE_FOLDER_GAP_PX }}
        >
          <FolderIcon
            size={TREE_FOLDER_PX}
            strokeWidth={1.75}
            aria-hidden
            className="shrink-0 dark:brightness-125"
            style={{ color: hue.solid, fill: 'color-mix(in oklab, var(--hue) 18%, transparent)' }}
          />
          <span className="truncate">{carnet.name}</span>
          {isAiCreated && (
            <Sparkles size={11} className="shrink-0 text-ai" aria-label={t('sidebar.aiBadge')} />
          )}
          {carnet.isPrivate && (
            <Lock size={10} className="shrink-0 text-muted-foreground" aria-hidden />
          )}
          {isPinned && (
            <Pin
              size={10}
              className="shrink-0 text-muted-foreground"
              aria-label={t('notebook.pinnedFrozenTooltip')}
            />
          )}
          {!isActive && hasActiveDescendant && !isExpanded && (
            <span className="h-1 w-1 shrink-0 rounded-full bg-foreground/50" aria-hidden />
          )}
        </button>

        {/* Count at rest. On hover / keyboard focus / open menu: "+" and "…" take its place.
            On touch screens only "…" shows (there is no hover and no right-click). */}
        <RowCount
          value={noteCount}
          className={cn('md:group-hover:hidden md:group-focus-within:hidden', menuOpen && 'hidden')}
        />
        <div
          className={cn(
            'hidden items-center gap-0.5 group-hover:flex group-focus-within:flex max-md:flex',
            menuOpen && 'flex',
          )}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onNewNote()
            }}
            className={cn(actionClass, 'max-md:hidden')}
            title={t('sidebar.newNoteTabsHint')}
            aria-label={t('sidebar.newNoteTabsHint')}
          >
            <Plus size={14} />
          </button>
          <button
            ref={moreRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              openMenuAtButton()
            }}
            className={actionClass}
            title={t('sidebarNav.notebookActions')}
            aria-label={t('sidebarNav.notebookActions')}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <MoreHorizontal size={14} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {contextMenu && (
          <NotebookContextMenu
            key={`${carnet.id}-${contextMenu.x}-${contextMenu.y}`}
            x={contextMenu.x}
            y={contextMenu.y}
            alignEnd={contextMenu.alignEnd}
            isPinned={isPinned}
            hueKey={hue.key}
            onClose={() => setContextMenu(null)}
            onNewNote={onNewNote}
            onNewSubNotebook={onAddSubNotebook}
            onRename={onRename}
            onTogglePin={onTogglePin}
            onSetColor={onSetColor}
            onDelete={onDelete}
          />
        )}
      </AnimatePresence>
    </>
  )
}

/* ──────────────────────────────────────────────
   Sidebar — single column on the app shell
   ────────────────────────────────────────────── */

export function Sidebar({
  className,
  user,
  showLabs = false,
  demoSignUpUrl,
}: {
  className?: string
  user?: any
  showLabs?: boolean
  demoSignUpUrl?: string
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const { t, language } = useLanguage()
  const tp = usePlural()
  const isRtl = textDirection(language) === 'rtl'
  const {
    notebooks,
    trashNotebook,
    updateNotebookOrderOptimistic,
    moveNotebookToParent,
    refreshNotebooks,
  } = useNotebooks()
  const { open: openSearch } = useSearchModal()
  const [sidebarWidth, setSidebarWidth] = useSidebarWidth()
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
  const [showAiWizard, setShowAiWizard] = useState(false)
  const [createParentId, setCreateParentId] = useState<string | null>(null)
  const [renamingNotebook, setRenamingNotebook] = useState<Notebook | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [isDark, setIsDark] = useState(false)
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const [shortcutLabel, setShortcutLabel] = useState('Ctrl K')
  const [assistantShortcut, setAssistantShortcut] = useState('Ctrl J')

  useEffect(() => {
    if (/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)) {
      setShortcutLabel('⌘K')
      setAssistantShortcut('⌘J')
    }
  }, [])

  // Mobile: the top bar opens the sidebar as a drawer.
  useEffect(() => {
    const handler = () => setIsMobileOpen(true)
    window.addEventListener('open-mobile-sidebar', handler)
    return () => window.removeEventListener('open-mobile-sidebar', handler)
  }, [])

  useEffect(() => {
    setIsMobileOpen(false)
  }, [pathname, searchParams])

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'))
  }, [])

  const toggleTheme = useCallback(() => {
    const next = !isDark
    setIsDark(next)
    // Cookie + localStorage: the server must know about dark mode, otherwise each page change
    // flashes light (the root layout rewrites <html>).
    persistThemePreference(next ? 'dark' : 'light')
    // Saved to the account too, so the choice follows the user to their other devices.
    void updateUserSettings({ theme: next ? 'dark' : 'light' }).catch(() => {})
  }, [isDark])
  const [deletingNotebook, setDeletingNotebook] = useState<Notebook | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isRenaming, setIsRenaming] = useState(false)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
  const expandedReady = useRef(false)
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set())
  const [aiNotebookIds, setAiNotebookIds] = useState<Set<string>>(() => new Set())
  // Notebooks follow the user's own order by default (drag and drop); the choice is remembered.
  const [sortOrder, setSortOrderState] = useState<SortOrder>('manual')
  const setSortOrder = useCallback((next: SortOrder) => {
    setSortOrderState(next)
    try {
      localStorage.setItem(NOTEBOOK_SORT_KEY, next)
    } catch {
      /* private mode */
    }
  }, [])
  useEffect(() => {
    try {
      const stored = localStorage.getItem(NOTEBOOK_SORT_KEY)
      if (stored === 'manual' || stored === 'newest' || stored === 'oldest' || stored === 'alpha')
        setSortOrderState(stored)
    } catch {
      /* private mode */
    }
  }, [])
  // Notes sharing a title prefix ("Alex Martin · Session 1") are grouped under it. On by default.
  const [groupByPrefix, setGroupByPrefixState] = useState(true)
  const setGroupByPrefix = useCallback((next: boolean) => {
    setGroupByPrefixState(next)
    try {
      localStorage.setItem(GROUP_PREFIX_KEY, next ? '1' : '0')
    } catch {
      /* private mode */
    }
  }, [])
  const [collapsedGroups, setCollapsedGroupsState] = useState<Set<string>>(() => new Set())
  const [groupsLoaded, setGroupsLoaded] = useState(false)
  // Written on every change (not from an effect, which would overwrite the stored value with the empty initial state).
  const setCollapsedGroups = useCallback((update: (prev: Set<string>) => Set<string>) => {
    setCollapsedGroupsState((prev) => {
      const next = update(prev)
      if (next !== prev) {
        try {
          localStorage.setItem(COLLAPSED_GROUPS_KEY, JSON.stringify([...next]))
        } catch {
          /* private mode */
        }
      }
      return next
    })
  }, [])
  useEffect(() => {
    try {
      setGroupByPrefixState(localStorage.getItem(GROUP_PREFIX_KEY) !== '0')
      const stored = JSON.parse(localStorage.getItem(COLLAPSED_GROUPS_KEY) || '[]')
      if (Array.isArray(stored))
        setCollapsedGroupsState(
          new Set(stored.filter((id): id is string => typeof id === 'string')),
        )
    } catch {
      /* private mode / corrupt value */
    }
    setGroupsLoaded(true)
  }, [])
  const toggleGroup = useCallback(
    (groupId: string) => {
      setCollapsedGroups((prev) => {
        const next = new Set(prev)
        if (!next.delete(groupId)) next.add(groupId)
        return next
      })
    },
    [setCollapsedGroups],
  )
  const [showNotebookFilter, setShowNotebookFilter] = useState(false)
  const [sortMenuOpen, setSortMenuOpen] = useState(false)
  const [notebookSearchQuery, setNotebookSearchQuery] = useState('')
  const [trashCount, setTrashCount] = useState(0)
  const [inboxCount, setInboxCount] = useState(0)
  const [dueFlashcards, setDueFlashcards] = useState(0)

  const queryClient = useQueryClient()
  const navIndex = useNoteNavIndex()
  const untitledLabel = t('notes.untitled')
  // Every active note, once: feeds the tree, "Pinned", "Recent" and the counts.
  const navNotes = useMemo(
    () => (navIndex.data ?? []).map((n) => (n.title ? n : { ...n, title: untitledLabel })),
    [navIndex.data, untitledLabel],
  )
  const notebookNotes = useMemo(() => {
    const map = new Map<string, typeof navNotes>()
    for (const n of navNotes) {
      if (!n.notebookId) continue
      const list = map.get(n.notebookId)
      if (list) list.push(n)
      else map.set(n.notebookId, [n])
    }
    return map
  }, [navNotes])
  // What each notebook lists: plain rows, and groups when the switch is on.
  const notebookEntries = useMemo(() => {
    const map = new Map<string, TreeEntry<(typeof navNotes)[number]>[]>()
    for (const [notebookId, list] of notebookNotes) {
      map.set(
        notebookId,
        groupByPrefix
          ? groupNotesByPrefix(list)
          : list.map((note) => ({ kind: 'note' as const, note })),
      )
    }
    return map
  }, [notebookNotes, groupByPrefix])

  useEffect(() => {
    setNoteListsOwner(user?.id)
  }, [user?.id])

  const notebooksPanelRef = useRef<HTMLDivElement>(null)

  const [draggedId, setDraggedId] = useState<string | null>(null)
  // Stable ref so the async drop handlers never see a stale closure
  const draggedIdRef = useRef<string | null>(null)
  const [orderedNotebooks, setOrderedNotebooks] = useState<Notebook[]>([])
  const dragOverId = useRef<string | null>(null)
  const isSavingRef = useRef(false)

  const rootNotebooks = useMemo(
    () => orderedNotebooks.filter((nb) => !nb.parentId),
    [orderedNotebooks],
  )
  const childNotebooks = useMemo(() => {
    const map = new Map<string, Notebook[]>()
    for (const nb of orderedNotebooks) {
      if (nb.parentId) {
        const children = map.get(nb.parentId) || []
        children.push(nb)
        map.set(nb.parentId, children)
      }
    }
    return map
  }, [orderedNotebooks])

  // A notebook's count = its notes + those of all its sub-notebooks (the tree lists only its own).
  const notebookTotals = useMemo(() => {
    const totals = new Map<string, number>()
    const visit = (id: string, seen: Set<string>): number => {
      if (seen.has(id)) return 0
      seen.add(id)
      const sum = (childNotebooks.get(id) || []).reduce(
        (acc, c) => acc + visit(c.id, seen),
        notebookNotes.get(id)?.length ?? 0,
      )
      totals.set(id, sum)
      return sum
    }
    for (const nb of orderedNotebooks) if (!nb.parentId) visit(nb.id, new Set())
    return totals
  }, [orderedNotebooks, childNotebooks, notebookNotes])

  // Dot of a note's notebook in "Pinned" / "Recent": the colour of its top-level notebook,
  // as in the tree (only top-level notebooks carry a dot there).
  const dotColorFor = useCallback(
    (notebookId: string | null) => {
      if (!notebookId) return null
      const byId = new Map(notebooks.map((nb) => [nb.id, nb]))
      let nb = byId.get(notebookId)
      for (let guard = 0; nb?.parentId && guard < 20; guard++) nb = byId.get(nb.parentId) ?? nb
      return nb ? getNotebookHue(nb).solid : null
    },
    [notebooks],
  )

  const filteredNotebookIds = useMemo(() => {
    const q = notebookSearchQuery.trim().toLowerCase()
    if (!q) return null
    const byId = new Map(notebooks.map((nb) => [nb.id, nb]))
    const ids = new Set<string>()
    for (const nb of notebooks) {
      const nameHit = nb.name.toLowerCase().includes(q)
      const noteHit = (notebookNotes.get(nb.id) || []).some((n) =>
        n.title.toLowerCase().includes(q),
      )
      if (!nameHit && !noteHit) continue
      ids.add(nb.id)
      let parentId = nb.parentId ?? null
      while (parentId && !ids.has(parentId)) {
        ids.add(parentId)
        parentId = byId.get(parentId)?.parentId ?? null
      }
    }
    return ids
  }, [notebooks, notebookNotes, notebookSearchQuery])

  const currentNotebookId = searchParams.get('notebook')
  const openNoteId = searchParams.get('openNote')
  const tabNoteIds = useOpenNoteIds()
  const newNoteHref = useNewNoteHref()

  // Which notebooks are unfolded survives a reload. (Declared persist-then-load: the first run
  // must not overwrite the stored value with the empty initial state.)
  useEffect(() => {
    if (!expandedReady.current) return
    try {
      localStorage.setItem(EXPANDED_KEY, JSON.stringify([...expandedIds]))
    } catch {
      /* private mode */
    }
  }, [expandedIds])
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(EXPANDED_KEY) || '[]')
      if (Array.isArray(stored) && stored.length > 0) {
        setExpandedIds(
          (prev) =>
            new Set([...prev, ...stored.filter((id): id is string => typeof id === 'string')]),
        )
      }
    } catch {
      /* private mode / corrupt value */
    }
    expandedReady.current = true
  }, [])

  useEffect(() => {
    if (!currentNotebookId) return
    setExpandedIds((prev) => {
      const next = new Set(prev)
      let id: string | null | undefined = currentNotebookId
      while (id) {
        next.add(id)
        const nb = notebooks.find((n) => n.id === id)
        id = nb?.parentId ?? null
      }
      return next
    })
  }, [currentNotebookId, notebooks])

  useEffect(() => {
    if (!filteredNotebookIds) return
    setExpandedIds((prev) => {
      const next = new Set(prev)
      for (const id of filteredNotebookIds) {
        const kids = childNotebooks.get(id) || []
        if (kids.some((c) => filteredNotebookIds.has(c.id))) next.add(id)
      }
      return next
    })
  }, [filteredNotebookIds, childNotebooks])

  useEffect(() => {
    if (!currentNotebookId) return
    const timer = window.setTimeout(() => {
      const el = notebooksPanelRef.current?.querySelector(
        `[data-notebook-id="${currentNotebookId}"]`,
      ) as HTMLElement | null
      el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [currentNotebookId])

  // ── Active destinations ──
  const isDashboardRoute = isDashboardHomeRoute(pathname, searchParams)
  const isInboxActive =
    pathname === '/home' &&
    searchParams.get('forceList') === '1' &&
    !searchParams.get('notebook') &&
    !searchParams.get('labels') &&
    !searchParams.get('archived') &&
    !searchParams.get('trashed') &&
    !searchParams.get('shared') &&
    !searchParams.get('reminders')
  const isLabsSection = pathname.startsWith('/lab') || pathname.startsWith('/brainstorm')
  const isRemindersRoute = pathname === '/home' && searchParams.get('reminders') === '1'
  const isSharedRoute = pathname === '/home' && searchParams.get('shared') === '1'
  const showLabsLinks =
    showLabs || pathname.startsWith('/lab') || pathname.startsWith('/brainstorm')

  const displayName = user?.name || user?.email || ''
  const initial = displayName ? displayName.charAt(0).toUpperCase() : 'M'

  const sortedNotebooks = useMemo(() => {
    const arr = [...notebooks]
    if (sortOrder === 'manual') return arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    if (sortOrder === 'alpha') return arr.sort((a, b) => a.name.localeCompare(b.name))
    if (sortOrder === 'newest')
      return arr.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    if (sortOrder === 'oldest')
      return arr.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    return arr
  }, [notebooks, sortOrder])

  // Sync orderedNotebooks from server ONLY when not in the middle of a drag save
  useEffect(() => {
    if (isSavingRef.current) return
    setOrderedNotebooks(sortedNotebooks)
  }, [sortedNotebooks])

  const refreshCounts = useCallback(() => {
    getTrashCount()
      .then(setTrashCount)
      .catch(() => {})
    getInboxCount()
      .then(setInboxCount)
      .catch(() => {})
  }, [])

  // "Shared with me" takes a row only when someone shared something (or a share is pending).
  const [hasShared, setHasShared] = useState(false)
  useEffect(() => {
    let cancelled = false
    Promise.all([
      getPendingShareCount().catch(() => 0),
      getAcceptedSharedNotes()
        .then((notes) => notes.length)
        .catch(() => 0),
    ]).then(([pending, accepted]) => {
      if (!cancelled) setHasShared(pending + accepted > 0)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // "Labs" (Atelier, Brainstorm) folds like a notebook: folded by default (two optional tools),
  // unfolded on its pages; the user's choice is remembered.
  const [labsFolded, setLabsFolded] = useState(true)
  useEffect(() => {
    try {
      setLabsFolded(localStorage.getItem(LABS_FOLD_KEY) !== '0')
    } catch {
      /* private mode */
    }
  }, [])
  const inLabs = pathname.startsWith('/lab') || pathname.startsWith('/brainstorm')
  useEffect(() => {
    if (inLabs) setLabsFolded(false)
  }, [inLabs])
  const toggleLabs = useCallback(() => {
    setLabsFolded((prev) => {
      const next = !prev
      try {
        localStorage.setItem(LABS_FOLD_KEY, next ? '1' : '0')
      } catch {
        /* private mode */
      }
      return next
    })
  }, [])

  useEffect(() => {
    refreshCounts()
  }, [refreshCounts])

  // Due cards change after a review session: refresh when the page changes.
  useEffect(() => {
    let cancelled = false
    getDueFlashcardCount()
      .then((count) => {
        if (!cancelled) setDueFlashcards(count)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [pathname])

  // AI-created notebook markers (localStorage, 7-day TTL)
  useEffect(() => {
    const refresh = () => setAiNotebookIds(listAiCreatedNotebookIds())
    refresh()
    window.addEventListener('memento-ai-created-changed', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener('memento-ai-created-changed', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  // The notes themselves come from the shared index; here only the counters of the footer / inbox.
  useEffect(() => {
    const onNoteChange = (e: Event) => {
      const detail = (e as CustomEvent<{ type: string }>).detail
      getInboxCount()
        .then((count: number) => setInboxCount(count))
        .catch(() => {})
      if (detail?.type === 'deleted')
        getTrashCount()
          .then(setTrashCount)
          .catch(() => {})
    }
    window.addEventListener(NOTE_CHANGE_EVENT, onNoteChange)
    return () => window.removeEventListener(NOTE_CHANGE_EVENT, onNoteChange)
  }, [])

  const {
    openMenu,
    openNote,
    moveNote,
    setPinned,
    overlays: noteOverlays,
  } = useSidebarNoteActions({
    notes: navNotes,
    openNoteId,
    onCountsChange: refreshCounts,
  })

  const handleCarnetClick = async (notebookId: string) => {
    // An open note is saved first; if that fails, the user stays on it.
    if (!(await saveBeforeLeavingNote())) return
    const params = new URLSearchParams()
    params.set('notebook', notebookId)
    params.set('forceList', '1')
    router.push(`/home?${params.toString()}`)
  }

  // ── Drag state ──
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [dropAction, setDropAction] = useState<'into' | 'before' | 'after' | null>(null)
  // Notebook under a dragged note (a note, not a notebook, is being dragged).
  const [noteDropTarget, setNoteDropTarget] = useState<string | null>(null)

  useEffect(() => {
    const clear = () => setNoteDropTarget(null)
    window.addEventListener('dragend', clear)
    window.addEventListener('drop', clear)
    return () => {
      window.removeEventListener('dragend', clear)
      window.removeEventListener('drop', clear)
    }
  }, [])

  const handleDragStart = useCallback((e: React.DragEvent, notebookId: string) => {
    draggedIdRef.current = notebookId
    setDraggedId(notebookId)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', notebookId)
  }, [])

  const handleDragEnd = useCallback(() => {
    draggedIdRef.current = null
    setDraggedId(null)
    dragOverId.current = null
    isSavingRef.current = false
    setDropTarget(null)
    setDropAction(null)
    setOrderedNotebooks(sortedNotebooks)
  }, [sortedNotebooks])

  const handleDropOnNotebook = useCallback(
    async (e: React.DragEvent, targetId: string, action: 'into' | 'before' | 'after') => {
      // Only a notebook dragged from this tree is handled here: any other drop (text, a file, a note)
      // is none of our business and must not turn into a "move failed" toast.
      if (!draggedIdRef.current) return
      e.preventDefault()
      e.stopPropagation()
      const dragId = draggedIdRef.current
      draggedIdRef.current = null
      setDraggedId(null)
      setDropTarget(null)
      setDropAction(null)
      dragOverId.current = null
      if (!dragId || dragId === targetId) return
      try {
        if (action === 'into') {
          await moveNotebookToParent(dragId, targetId)
        } else {
          // before/after: move to the target's level and reorder
          const target = orderedNotebooks.find((nb) => nb.id === targetId)
          const newParentId = target?.parentId ?? null

          const dragged = orderedNotebooks.find((nb) => nb.id === dragId)
          if (dragged?.parentId !== newParentId) {
            await moveNotebookToParent(dragId, newParentId)
          }

          const siblings = orderedNotebooks.filter(
            (nb) => (nb.parentId ?? null) === newParentId && nb.id !== dragId,
          )
          const targetIdx = siblings.findIndex((nb) => nb.id === targetId)
          const insertAt = action === 'before' ? targetIdx : targetIdx + 1
          siblings.splice(insertAt, 0, { id: dragId } as (typeof siblings)[0])
          // Switch to manual sort so the order shows
          setSortOrder('manual')
          await updateNotebookOrderOptimistic(siblings.map((nb) => nb.id))
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t('sidebar.moveFailed'))
        setOrderedNotebooks(sortedNotebooks)
      }
    },
    [
      moveNotebookToParent,
      updateNotebookOrderOptimistic,
      orderedNotebooks,
      sortedNotebooks,
      setSortOrder,
      t,
    ],
  )

  const handleDropToRoot = useCallback(
    async (e: React.DragEvent) => {
      if (!draggedIdRef.current) return
      e.preventDefault()
      const dragId = draggedIdRef.current
      draggedIdRef.current = null
      setDraggedId(null)
      setDropTarget(null)
      setDropAction(null)
      dragOverId.current = null
      if (!dragId) return
      try {
        await moveNotebookToParent(dragId, null)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t('sidebar.moveFailed'))
        setOrderedNotebooks(sortedNotebooks)
      }
    },
    [moveNotebookToParent, sortedNotebooks, t],
  )

  const sortLabels: Record<SortOrder, string> = {
    newest: t('sidebar.sortNewest'),
    oldest: t('sidebar.sortOldest'),
    alpha: t('sidebar.sortAlpha'),
    manual: t('sidebar.sortManual'),
  }

  // A note opened from anywhere: unfold its notebook so the note shows (highlighted) in the tree.
  useEffect(() => {
    if (!openNoteId || !currentNotebookId) return
    setExpandedIds((prev) =>
      prev.has(currentNotebookId) ? prev : new Set(prev).add(currentNotebookId),
    )
  }, [openNoteId, currentNotebookId])

  // The group holding the open note unfolds when the note opens (the user may fold it again afterwards).
  const openGroupId = useMemo(() => {
    if (!openNoteId) return null
    const note = navNotes.find((n) => n.id === openNoteId)
    if (!note?.notebookId) return null
    for (const entry of notebookEntries.get(note.notebookId) ?? []) {
      if (entry.kind === 'group' && entry.members.some((m) => m.note.id === openNoteId))
        return `${note.notebookId}:${entry.key}`
    }
    return null
  }, [openNoteId, navNotes, notebookEntries])
  useEffect(() => {
    if (!openGroupId || !groupsLoaded) return
    setCollapsedGroups((prev) => {
      if (!prev.has(openGroupId)) return prev
      const next = new Set(prev)
      next.delete(openGroupId)
      return next
    })
  }, [openGroupId, groupsLoaded, setCollapsedGroups])

  // A notebook lists its first notes, plus the open ones further down: they are the ones looked for.
  const entriesInTree = useCallback(
    (entries: TreeEntry<(typeof navNotes)[number]>[]) => {
      const isOpenNote = (id: string) => id === openNoteId || tabNoteIds.has(id)
      return entries.filter(
        (entry, index) =>
          index < TREE_NOTE_LIMIT ||
          (entry.kind === 'group'
            ? entry.members.some((m) => isOpenNote(m.note.id))
            : isOpenNote(entry.note.id)),
      )
    },
    [openNoteId, tabNoteIds],
  )

  // Notes on screen in the unfolded tree: "Recent" leaves them out, so a note is not listed
  // twice (or three times, with "Pinned") in the sidebar.
  const treeVisibleNoteIds = useMemo(() => {
    const ids = new Set<string>()
    const isOpen = (id: string) => expandedIds.has(id) || pinnedIds.has(id)
    const byId = new Map(orderedNotebooks.map((nb) => [nb.id, nb]))
    const ancestorsOpen = (nb: Notebook) => {
      let parentId = nb.parentId ?? null
      for (let guard = 0; parentId && guard < 20; guard++) {
        if (!isOpen(parentId)) return false
        if (filteredNotebookIds && !filteredNotebookIds.has(parentId)) return false
        parentId = byId.get(parentId)?.parentId ?? null
      }
      return true
    }
    for (const nb of orderedNotebooks) {
      if (!isOpen(nb.id) || !ancestorsOpen(nb)) continue
      if (filteredNotebookIds && !filteredNotebookIds.has(nb.id)) continue
      for (const entry of entriesInTree(notebookEntries.get(nb.id) ?? [])) {
        if (entry.kind === 'note') ids.add(entry.note.id)
        else if (!collapsedGroups.has(`${nb.id}:${entry.key}`))
          for (const m of entry.members) ids.add(m.note.id)
      }
    }
    return ids
  }, [
    orderedNotebooks,
    expandedIds,
    pinnedIds,
    filteredNotebookIds,
    notebookEntries,
    collapsedGroups,
    entriesInTree,
  ])

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  useEffect(() => {
    try {
      const stored = localStorage.getItem('memento-pinned-notebooks')
      if (stored) setPinnedIds(new Set(JSON.parse(stored)))
    } catch {
      // blocked storage or corrupt value: no pinned notebooks
    }
  }, [])

  const togglePin = useCallback((id: string) => {
    setPinnedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
        setExpandedIds((e) => {
          const ne = new Set(e)
          ne.delete(id)
          return ne
        })
      } else {
        next.add(id)
        setExpandedIds((e) => {
          const ne = new Set(e)
          ne.add(id)
          return ne
        })
      }
      try {
        localStorage.setItem('memento-pinned-notebooks', JSON.stringify([...next]))
      } catch {
        // blocked or full storage: the pin lasts for this visit only
      }
      return next
    })
  }, [])

  const handleStartRename = useCallback((notebook: Notebook) => {
    setRenamingNotebook(notebook)
    setRenameValue(notebook.name)
  }, [])

  const handleConfirmRename = useCallback(async () => {
    if (!renamingNotebook || !renameValue.trim()) return
    setIsRenaming(true)
    try {
      const res = await fetch(`/api/notebooks/${renamingNotebook.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: renameValue.trim() }),
      })
      if (!res.ok) throw new Error('Rename failed')
      setRenamingNotebook(null)
      setRenameValue('')
      await refreshNotebooks()
    } catch (err) {
      console.error('Rename failed:', err)
    } finally {
      setIsRenaming(false)
    }
  }, [renamingNotebook, renameValue, refreshNotebooks])

  const handleSetColor = useCallback(
    async (notebookId: string, hueKey: string) => {
      try {
        const res = await fetch(`/api/notebooks/${notebookId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ color: hueKey }),
        })
        if (!res.ok) throw new Error('Color update failed')
        await refreshNotebooks()
      } catch (err) {
        console.error('Color update failed:', err)
      }
    },
    [refreshNotebooks],
  )

  const getDescendantIds = useCallback(
    (notebookId: string): string[] => {
      const ids: string[] = []
      const children = childNotebooks.get(notebookId) || []
      for (const child of children) {
        ids.push(child.id)
        ids.push(...getDescendantIds(child.id))
      }
      return ids
    },
    [childNotebooks],
  )

  const handleConfirmDelete = useCallback(async () => {
    if (!deletingNotebook) return
    setIsDeleting(true)
    try {
      await trashNotebook(deletingNotebook.id)
      setDeletingNotebook(null)
      if (currentNotebookId === deletingNotebook.id) {
        router.push('/home')
      }
    } catch (err) {
      console.error('Trash failed:', err)
    } finally {
      setIsDeleting(false)
    }
  }, [deletingNotebook, trashNotebook, currentNotebookId, router])

  const renderCarnetTree = useCallback(
    (parentId: string | undefined, level: number): React.ReactNode => {
      const items = (
        parentId === undefined ? rootNotebooks : childNotebooks.get(parentId) || []
      ).filter((notebook) => !filteredNotebookIds || filteredNotebookIds.has(notebook.id))

      return items.map((notebook: Notebook) => {
        const isActive = currentNotebookId === notebook.id
        const notes = notebookNotes.get(notebook.id) || []
        // Groups count as one row each toward the limit; "Show more" counts the notes left out.
        const entries = notebookEntries.get(notebook.id) || []
        const shownEntries = entriesInTree(entries)
        const hiddenCount = notes.length - countEntryNotes(shownEntries)
        const isDragging = draggedId === notebook.id
        const children = childNotebooks.get(notebook.id) || []
        // Expandable when it holds sub-notebooks or notes: both are listed when unfolded.
        const hasContent = children.length > 0 || notes.length > 0
        const hasDescendant = (nid: string): boolean => {
          const desc = childNotebooks.get(nid) || []
          return desc.some((c) => currentNotebookId === c.id || hasDescendant(c.id))
        }
        const hasActiveDescendant = hasDescendant(notebook.id)
        // A notebook stays expanded if: manually expanded OR is pinned
        const isExpanded = expandedIds.has(notebook.id) || pinnedIds.has(notebook.id)
        const isDropTarget = dropTarget === notebook.id && !!draggedId && draggedId !== notebook.id
        const isNoteDropTarget = noteDropTarget === notebook.id

        return (
          <div key={notebook.id} className="space-y-0.5">
            <div
              draggable
              onDragStart={(e) => {
                e.stopPropagation()
                handleDragStart(e, notebook.id)
              }}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => {
                // A note dragged from the tree / Pinned / Recent: drop it into this notebook.
                if (isNoteDrag(e)) {
                  e.preventDefault()
                  e.stopPropagation()
                  e.dataTransfer.dropEffect = 'move'
                  setNoteDropTarget(notebook.id)
                  return
                }
                // Anything else (text, files…) is ignored unless a notebook of this tree is being dragged.
                if (!draggedIdRef.current) return
                e.preventDefault()
                e.stopPropagation()
                if (draggedIdRef.current === notebook.id) return
                e.dataTransfer.dropEffect = 'move'
                const rect = e.currentTarget.getBoundingClientRect()
                const pct = (e.clientY - rect.top) / rect.height
                setDropTarget(notebook.id)
                if (pct < 0.3) setDropAction('before')
                else if (pct > 0.7) setDropAction('after')
                else setDropAction('into')
              }}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node)) return
                setNoteDropTarget((cur) => (cur === notebook.id ? null : cur))
                if (dropTarget === notebook.id) {
                  setDropTarget(null)
                  setDropAction(null)
                }
              }}
              onDrop={(e) => {
                if (isNoteDrag(e)) {
                  e.preventDefault()
                  e.stopPropagation()
                  setNoteDropTarget(null)
                  const noteId = e.dataTransfer.getData(NOTE_DRAG_MIME)
                  if (noteId) void moveNote(noteId, notebook.id)
                  return
                }
                if (!draggedIdRef.current) return
                e.preventDefault()
                e.stopPropagation()
                const action = (dropTarget === notebook.id ? dropAction : null) ?? 'into'
                handleDropOnNotebook(e, notebook.id, action as 'into' | 'before' | 'after')
              }}
              className={cn(
                'relative rounded-lg',
                ((isDropTarget && dropAction === 'into') || isNoteDropTarget) &&
                  'ring-1 ring-inset ring-ring',
                isDragging && 'opacity-40',
              )}
            >
              {isDropTarget && dropAction === 'before' && (
                <div className="pointer-events-none absolute -top-px end-0 start-0 z-10 h-0.5 rounded-full bg-ring" />
              )}
              {isDropTarget && dropAction === 'after' && (
                <div className="pointer-events-none absolute -bottom-px end-0 start-0 z-10 h-0.5 rounded-full bg-ring" />
              )}
              <NotebookRow
                carnet={{
                  id: notebook.id,
                  name: notebook.name,
                  isPrivate: notebook.isPrivate,
                  color: notebook.color,
                }}
                onSetColor={(hueKey) => {
                  void handleSetColor(notebook.id, hueKey)
                }}
                isActive={isActive}
                noteCount={notebookTotals.get(notebook.id) ?? notes.length}
                onCarnetClick={() => {
                  // Folds only from the notebook's own page: with a note open, the click goes back to it.
                  if (currentNotebookId === notebook.id && !openNoteId) {
                    if (hasContent) toggleExpand(notebook.id)
                  } else {
                    void handleCarnetClick(notebook.id)
                  }
                }}
                onNewNote={() =>
                  router.push(
                    `/home?${new URLSearchParams({ notebook: notebook.id, forceList: '1', new: '1' }).toString()}`,
                  )
                }
                onAddSubNotebook={() => {
                  setCreateParentId(notebook.id)
                  setIsCreateDialogOpen(true)
                  if (!expandedIds.has(notebook.id)) toggleExpand(notebook.id)
                }}
                onRename={() => handleStartRename(notebook)}
                onDelete={() => setDeletingNotebook(notebook)}
                onTogglePin={() => togglePin(notebook.id)}
                isPinned={pinnedIds.has(notebook.id)}
                isAiCreated={aiNotebookIds.has(notebook.id)}
                level={level}
                parentId={notebook.parentId}
                isExpanded={isExpanded}
                toggleExpand={() => toggleExpand(notebook.id)}
                hasChildNotebooks={hasContent}
                hasActiveDescendant={hasActiveDescendant}
              />
            </div>
            {isExpanded && hasContent && (
              <div className="relative space-y-0.5">
                {/* Guide line under the parent's chevron */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-1 w-px bg-shell-guide"
                  style={{ insetInlineStart: `${treeGuideStart(level)}px` }}
                />
                {children.length > 0 && renderCarnetTree(notebook.id, level + 1)}
                {shownEntries.map((entry) => {
                  if (entry.kind === 'note') {
                    return (
                      <SidebarNoteRow
                        key={entry.note.id}
                        note={entry.note}
                        variant="tree"
                        isOpen={openNoteId === entry.note.id}
                        indentPx={treeLabelStart(level)}
                        hue={getNotebookHue(notebook).solid}
                        onOpen={openNote}
                        onMenu={openMenu}
                      />
                    )
                  }
                  const groupId = `${notebook.id}:${entry.key}`
                  const groupExpanded = !collapsedGroups.has(groupId)
                  const holdsOpenNote = entry.members.some((m) => m.note.id === openNoteId)
                  return (
                    <div key={`g:${entry.key}`} className="relative space-y-0.5">
                      <NoteGroupRow
                        label={entry.label}
                        count={entry.members.length}
                        expanded={groupExpanded}
                        holdsOpenNote={holdsOpenNote}
                        tabNoteId={
                          entry.members.find(
                            (m) => m.note.id !== openNoteId && tabNoteIds.has(m.note.id),
                          )?.note.id
                        }
                        indentPx={treeLabelStart(level)}
                        groupId={groupId}
                        notebookId={notebook.id}
                        onToggle={() => toggleGroup(groupId)}
                      />
                      {groupExpanded && (
                        <>
                          <span
                            aria-hidden
                            className="pointer-events-none absolute bottom-1 top-[30px] w-px bg-shell-guide"
                            style={{
                              insetInlineStart: `${treeLabelStart(level) + TREE_CHEVRON_PX / 2}px`,
                            }}
                          />
                          {entry.members.map((m) => (
                            <SidebarNoteRow
                              key={m.note.id}
                              note={m.note}
                              displayTitle={m.childTitle}
                              groupId={groupId}
                              variant="tree"
                              isOpen={openNoteId === m.note.id}
                              indentPx={treeLabelStart(level) + TREE_CHEVRON_PX}
                              hue={getNotebookHue(notebook).solid}
                              onOpen={openNote}
                              onMenu={openMenu}
                            />
                          ))}
                        </>
                      )}
                    </div>
                  )
                })}
                {hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCarnetClick(notebook.id)}
                    data-tree-item="more"
                    data-parent-id={notebook.id}
                    className="flex h-[28px] w-full items-center rounded-lg pe-2 text-start text-[12.5px] text-muted-foreground transition-colors hover:bg-shell-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    style={{ paddingInlineStart: `${treeLabelStart(level)}px` }}
                  >
                    {t('todayView.showMore', { count: hiddenCount })}
                  </button>
                )}
              </div>
            )}
          </div>
        )
      })
    },
    [
      rootNotebooks,
      childNotebooks,
      filteredNotebookIds,
      currentNotebookId,
      openNoteId,
      tabNoteIds,
      entriesInTree,
      openNote,
      openMenu,
      moveNote,
      notebookTotals,
      noteDropTarget,
      t,
      notebookNotes,
      notebookEntries,
      collapsedGroups,
      toggleGroup,
      draggedId,
      dropTarget,
      dropAction,
      expandedIds,
      pinnedIds,
      aiNotebookIds,
      router,
      toggleExpand,
      handleCarnetClick,
      handleDragStart,
      handleDragEnd,
      handleDropOnNotebook,
      handleStartRename,
      togglePin,
      handleSetColor,
    ],
  )

  // Keyboard navigation in the tree. Focus sits on a notebook label or a note; ↑/↓ move between the
  // visible rows (collapsed branches are not rendered), →/← unfold / fold or step into / out of a
  // notebook (mirrored in RTL), F2 renames a notebook. Enter / Space open, as on any button.
  const onTreeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const item = e.target as HTMLElement
    if (!(item instanceof HTMLElement) || !item.dataset.treeItem) return
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const panel = e.currentTarget
    const items = Array.from(panel.querySelectorAll<HTMLElement>('[data-tree-item]'))
    const i = items.indexOf(item)
    if (i < 0) return
    const kind = item.dataset.treeItem
    const forwardKey = isRtl ? 'ArrowLeft' : 'ArrowRight'
    const backKey = isRtl ? 'ArrowRight' : 'ArrowLeft'
    const focusItem = (el: HTMLElement | null | undefined) => {
      if (!el) return
      el.focus()
      el.scrollIntoView({ block: 'nearest' })
    }
    const groupItem = () => {
      const gid = item.dataset.groupId
      return gid
        ? panel.querySelector<HTMLElement>(
            `[data-tree-item="group"][data-group-id="${CSS.escape(gid)}"]`,
          )
        : null
    }
    const parentItem = () => {
      const pid = item.dataset.parentId
      return pid
        ? panel.querySelector<HTMLElement>(
            `[data-tree-item="notebook"][data-notebook-id="${CSS.escape(pid)}"]`,
          )
        : null
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      focusItem(items[i + 1])
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      focusItem(items[i - 1])
    } else if (e.key === 'Home') {
      e.preventDefault()
      focusItem(items[0])
    } else if (e.key === 'End') {
      e.preventDefault()
      focusItem(items[items.length - 1])
    } else if (e.key === forwardKey) {
      if ((kind !== 'notebook' && kind !== 'group') || item.dataset.expandable !== 'true') return
      e.preventDefault()
      if (item.getAttribute('aria-expanded') === 'true') focusItem(items[i + 1])
      else if (kind === 'group') item.click()
      else if (item.dataset.notebookId) toggleExpand(item.dataset.notebookId)
    } else if (e.key === backKey) {
      if (kind === 'group' && item.getAttribute('aria-expanded') === 'true') {
        e.preventDefault()
        item.click()
      } else if (kind === 'note' && item.dataset.groupId && groupItem()) {
        e.preventDefault()
        focusItem(groupItem())
      } else if (
        kind === 'notebook' &&
        item.dataset.expandable === 'true' &&
        item.getAttribute('aria-expanded') === 'true' &&
        item.dataset.notebookId
      ) {
        e.preventDefault()
        toggleExpand(item.dataset.notebookId)
      } else {
        const parent = parentItem()
        if (parent) {
          e.preventDefault()
          focusItem(parent)
        }
      }
    } else if (e.key === 'F2' && kind === 'notebook') {
      const notebook = notebooks.find((n) => n.id === item.dataset.notebookId)
      if (notebook) {
        e.preventDefault()
        handleStartRename(notebook)
      }
    }
  }

  const headerIconButton =
    'flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-foreground/[0.07] aria-pressed:text-foreground data-[state=open]:bg-foreground/[0.07] data-[state=open]:text-foreground'

  return (
    <>
      <AnimatePresence>
        {isMobileOpen && (
          <motion.div
            key="sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[60] bg-black/40 md:hidden"
            onClick={() => setIsMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      <aside
        aria-label={t('common.mainNavigation')}
        className={cn(
          'fixed inset-y-0 start-0 z-[70] flex h-full w-[280px] shrink-0 flex-col bg-shell text-foreground',
          'transition-transform duration-300 ease-out motion-reduce:transition-none',
          'md:relative md:z-auto md:w-[var(--sidebar-w,272px)] md:translate-x-0',
          isMobileOpen
            ? 'translate-x-0 shadow-2xl'
            : isRtl
              ? 'translate-x-full'
              : '-translate-x-full',
          className,
        )}
        style={{ ['--sidebar-w' as string]: `${sidebarWidth}px` }}
      >
        <SidebarResizeHandle width={sidebarWidth} isRtl={isRtl} onCommit={setSidebarWidth} />

        {/* ── Top: brand + command bar ── */}
        <div className="shrink-0 space-y-2.5 px-2 pb-3 pt-3">
          <div className="flex items-center gap-2.5 ps-1.5">
            <Link
              href="/home"
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden
                className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px] bg-foreground font-serif text-lg italic leading-none text-background"
              >
                m
              </span>
              <span className="truncate font-serif text-[21px] font-medium leading-none tracking-[-0.01em]">
                Memento
              </span>
            </Link>
            <NotificationPanel variant="shell" />
          </div>

          <div className="flex items-center gap-1.5">
            {/* Same sentence as the ⌘K window; the field is too narrow for it, so it is the
                accessible name and the tooltip, and the field shows "Search…". */}
            <Tooltip delayDuration={300}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={openSearch}
                  aria-label={t('shell.searchOrCapture')}
                  aria-keyshortcuts={shortcutLabel === '⌘K' ? 'Meta+K' : 'Control+K'}
                  className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-canvas-border bg-card px-2.5 text-start text-[13px] text-muted-foreground shadow-canvas transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Search size={15} aria-hidden className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{t('shell.searchShort')}</span>
                  <kbd className="shrink-0 font-mono text-xs text-muted-foreground max-md:hidden">
                    {shortcutLabel}
                  </kbd>
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start">
                {t('shell.searchOrCapture')}
              </TooltipContent>
            </Tooltip>
            {/* "New note", always in the same place: in the open notebook, or the inbox.
                The one accent-coloured control present on every screen: it is what shows the
                user's accent colour choice (Settings → Appearance). */}
            <Tooltip delayDuration={300}>
              <TooltipTrigger asChild>
                <Link
                  href={newNoteHref}
                  aria-label={
                    currentNotebookId ? t('shell.newNoteInNotebook') : t('shell.newNoteInInbox')
                  }
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-primary text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-shell"
                >
                  <SquarePen size={16} aria-hidden />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {currentNotebookId ? t('shell.newNoteInNotebook') : t('shell.newNoteInInbox')}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* ── Primary navigation ── */}
        <nav className="shrink-0 space-y-px px-2">
          <NavRow
            icon={CalendarDays}
            label={t('shell.today')}
            href="/home"
            isActive={isDashboardRoute}
          />
          <NavRow
            icon={Inbox}
            label={t('sidebar.inbox')}
            href="/home?forceList=1"
            isActive={isInboxActive}
            count={inboxCount}
            onNoteDrop={(noteId) => {
              void moveNote(noteId, null)
            }}
          />
          {/* Reminders and shared notes are not parts of the inbox: their own rows, same level. */}
          <NavRow
            icon={AlarmClock}
            label={t('sidebar.reminders')}
            href="/home?reminders=1&forceList=1"
            isActive={isRemindersRoute}
          />
          <NavRow
            icon={ListTodo}
            label={t('tasks.title')}
            href="/tasks"
            isActive={pathname === '/tasks'}
          />
          <NavRow
            icon={NotebookPen}
            label={t('journal.title')}
            href="/journal"
            isActive={pathname === '/journal'}
          />
          {(hasShared || isSharedRoute) && (
            <NavRow
              icon={Users}
              label={t('sidebar.sharedWithMe')}
              href="/home?shared=1&forceList=1"
              isActive={isSharedRoute}
            />
          )}
          <NavRow
            icon={GraduationCap}
            label={t('nav.revision')}
            href="/revision"
            isActive={pathname.startsWith('/revision')}
            count={dueFlashcards}
            countLabel={tp('sidebar.dueCards', dueFlashcards)}
          />
        </nav>

        {/* ── Less frequent tools, with their names like the rest of the menu ── */}
        <div className="mx-2 mt-1.5 shrink-0 space-y-px border-t border-shell-guide pt-1.5">
          <NavRow
            icon={Bot}
            label={t('nav.agents')}
            href="/agents"
            isActive={pathname.startsWith('/agents')}
          />
          <NavRow
            icon={Waypoints}
            label={t('nav.insights')}
            href="/insights"
            isActive={pathname === '/insights'}
          />
          {/* Global assistant: chat with all the notes (also ⌘J / Ctrl J) */}
          <NavRow
            icon={Sparkles}
            iconClassName="text-ai group-hover:text-ai"
            label={t('shell.assistant')}
            shortcut={assistantShortcut}
            isActive={false}
            onClick={() => openAssistant()}
          />
          {/* "Labs" (the name of the setting that shows them): Atelier and Brainstorm. */}
          {showLabsLinks && (
            <NavRow
              icon={FlaskConical}
              label={t('shell.labs')}
              onClick={toggleLabs}
              expanded={!labsFolded}
              isActive={isLabsSection && labsFolded}
            />
          )}
          {showLabsLinks && !labsFolded && (
            <div className="mt-0.5 space-y-px">
              <NavRow
                sub
                icon={FlaskConical}
                label={t('nav.lab')}
                href="/lab"
                isActive={pathname.startsWith('/lab')}
              />
              <NavRow
                sub
                icon={FlaskConical}
                label={t('shell.brainstorm')}
                href="/brainstorm"
                isActive={pathname.startsWith('/brainstorm')}
              />
            </div>
          )}
        </div>

        {/* ── Pinned and recent notes (each hidden when empty) ── */}
        <div className="custom-scrollbar max-h-[38%] shrink-0 overflow-y-auto md:me-1.5">
          <NoteSections
            notes={navNotes}
            indexLoaded={!!navIndex.data}
            openNoteId={openNoteId}
            dotColorFor={dotColorFor}
            onOpen={openNote}
            onMenu={openMenu}
            onUnpin={(noteId) => {
              void setPinned(noteId, false)
            }}
            hiddenFromRecent={treeVisibleNoteIds}
          />
        </div>

        {/* ── Notebooks ── */}
        <div className="mt-3 flex min-h-0 flex-1 flex-col">
          <div className="group/header flex h-7 shrink-0 items-center gap-1 px-2 ps-4">
            <h2 className="flex-1 truncate text-xs font-medium text-muted-foreground">
              {t('nav.notebooks')}
            </h2>
            <div
              className={cn(
                'flex items-center gap-0.5 transition-opacity duration-150 motion-reduce:transition-none',
                'opacity-0 group-hover/header:opacity-100 focus-within:opacity-100 max-md:opacity-100 pointer-coarse:opacity-100',
                sortMenuOpen && 'opacity-100',
              )}
            >
              <button
                type="button"
                onClick={() => setShowNotebookFilter((s) => !s)}
                className={headerIconButton}
                title={t('shell.filterNotebooks')}
                aria-label={t('shell.filterNotebooks')}
                aria-pressed={showNotebookFilter}
              >
                <ListFilter size={14} />
              </button>
              <DropdownMenu open={sortMenuOpen} onOpenChange={setSortMenuOpen}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={headerIconButton}
                    title={t('sidebar.sortOrder')}
                    aria-label={t('sidebar.sortOrder')}
                  >
                    <ArrowUpDown size={14} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  {(['manual', 'alpha', 'newest', 'oldest'] as SortOrder[]).map((order) => (
                    <DropdownMenuItem
                      key={order}
                      onClick={() => setSortOrder(order)}
                      className={cn(
                        'cursor-pointer justify-between',
                        sortOrder === order && 'font-medium',
                      )}
                    >
                      {sortLabels[order]}
                      {sortOrder === order && (
                        <Check size={14} aria-hidden className="text-muted-foreground" />
                      )}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setGroupByPrefix(!groupByPrefix)}
                    role="menuitemcheckbox"
                    aria-checked={groupByPrefix}
                    className={cn('cursor-pointer justify-between', groupByPrefix && 'font-medium')}
                  >
                    {t('sidebarNav.groupByPrefix')}
                    {groupByPrefix && (
                      <Check size={14} aria-hidden className="text-muted-foreground" />
                    )}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <button
                type="button"
                onClick={() => setExpandedIds(new Set())}
                className={headerIconButton}
                title={t('sidebarNav.collapseAll')}
                aria-label={t('sidebarNav.collapseAll')}
              >
                <ChevronsDownUp size={14} />
              </button>
              <button
                type="button"
                onClick={() => setShowAiWizard(true)}
                className={headerIconButton}
                title={t('wizard.title')}
                aria-label={t('wizard.title')}
              >
                <Sparkles size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateParentId(null)
                  setIsCreateDialogOpen(true)
                }}
                className={headerIconButton}
                title={t('notebook.create')}
                aria-label={t('notebook.create')}
              >
                <Plus size={15} />
              </button>
            </div>
          </div>

          {(showNotebookFilter || notebookSearchQuery) && (
            <div className="relative mx-2 mb-1 shrink-0">
              <input
                type="text"
                autoFocus
                value={notebookSearchQuery}
                onChange={(e) => setNotebookSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setNotebookSearchQuery('')
                    setShowNotebookFilter(false)
                  }
                }}
                placeholder={t('sidebar.searchNotebooksPlaceholder')}
                className="h-7 w-full rounded-md border border-canvas-border bg-canvas pe-7 ps-2 text-[13px] text-foreground outline-none placeholder:text-muted-foreground focus:border-ring"
              />
              {notebookSearchQuery && (
                <button
                  type="button"
                  onClick={() => setNotebookSearchQuery('')}
                  className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                  aria-label={t('sidebar.clearSearch')}
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}

          <div
            ref={notebooksPanelRef}
            className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-3 md:me-1.5"
            onKeyDown={onTreeKeyDown}
          >
            {/* Root drop zone — only takes room while a notebook is being dragged */}
            <div
              className={cn(
                'flex items-center justify-center overflow-hidden rounded-md text-xs transition-all duration-150',
                draggedId
                  ? 'mb-1 h-8 border border-dashed border-ring/50 text-muted-foreground'
                  : 'pointer-events-none h-0 opacity-0',
              )}
              onDrop={handleDropToRoot}
              onDragOver={(e) => {
                e.preventDefault()
                e.stopPropagation()
              }}
              onDragEnter={(e) => {
                e.preventDefault()
              }}
            >
              {t('sidebar.dropToRoot')}
            </div>

            <div
              className="min-h-[60px] space-y-0.5"
              onDrop={handleDropToRoot}
              onDragOver={(e) => {
                if (draggedIdRef.current) e.preventDefault()
              }}
            >
              {renderCarnetTree(undefined, 0)}
            </div>
          </div>
        </div>

        {/* ── Footer: plan + utilities ── */}
        <div className="shrink-0 space-y-1 px-2 pb-2.5 pt-1">
          {user?.demoExpiresAt && (
            <DemoNotice expiresAt={user.demoExpiresAt} signUpUrl={demoSignUpUrl} />
          )}
          <div className="flex items-center gap-0.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={t('sidebar.accountMenu')}
                  title={displayName || undefined}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-sunken text-xs font-semibold text-foreground ring-1 ring-border">
                    {initial}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top" className="w-56">
                <DropdownMenuItem asChild>
                  <Link href="/settings/profile" className="flex cursor-pointer items-center gap-2">
                    <User className="h-4 w-4" />
                    {t('sidebar.profile')}
                  </Link>
                </DropdownMenuItem>
                {(user as { role?: string } | undefined)?.role === 'ADMIN' && (
                  <DropdownMenuItem asChild>
                    <a href="/admin" className="flex cursor-pointer items-center gap-2">
                      <Shield className="h-4 w-4" />
                      {t('nav.adminDashboard')}
                    </a>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  onClick={toggleTheme}
                  className="flex cursor-pointer items-center gap-2"
                >
                  {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  {isDark ? t('sidebar.lightMode') : t('sidebar.darkMode')}
                </DropdownMenuItem>

                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => performSignOut('/login')}
                >
                  <LogOut className="me-2 h-4 w-4" />
                  {t('sidebar.signOut')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="flex-1" />
            <FooterIconLink
              href="/archive"
              label={t('sidebar.archive')}
              isActive={pathname === '/archive'}
            >
              <Archive size={14} aria-hidden />
            </FooterIconLink>
            <FooterIconLink
              href="/trash"
              label={t('sidebar.trash')}
              isActive={pathname === '/trash'}
            >
              <Trash2 size={14} aria-hidden />
              {trashCount > 0 && (
                <span
                  className="absolute end-1 top-1 h-1.5 w-1.5 rounded-full bg-destructive"
                  aria-hidden
                />
              )}
            </FooterIconLink>
            <FooterIconLink href="/help" label={t('sidebar.help')} target="_blank">
              <CircleHelp size={14} aria-hidden />
            </FooterIconLink>
            <FooterIconLink
              href="/settings"
              label={t('nav.settings')}
              isActive={pathname.startsWith('/settings')}
            >
              <Settings size={14} aria-hidden />
            </FooterIconLink>
          </div>
        </div>
      </aside>

      {noteOverlays}

      <CreateNotebookDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        parentNotebookId={createParentId}
      />

      {showAiWizard && (
        <AiNotebookWizard
          onClose={() => setShowAiWizard(false)}
          onComplete={async (notebookId: string) => {
            // 1) Mark as AI-created and expand in the sidebar
            try {
              const { markAiCreatedNotebook } = await import('@/lib/ai-created-highlight')
              markAiCreatedNotebook(notebookId)
            } catch {
              /* ignore */
            }
            setAiNotebookIds((prev) => new Set(prev).add(notebookId))
            setExpandedIds((prev) => {
              const next = new Set(prev)
              next.add(notebookId)
              return next
            })
            // 2) Reload the notebooks (otherwise the notebook only appears after a page reload)
            await refreshNotebooks()
            // 3) Reload the note index (the new notebook's notes appear in the tree)
            await queryClient.invalidateQueries({ queryKey: NOTE_NAV_INDEX_KEY })
            setShowAiWizard(false)
            // 4) Open the notebook
            router.push(`/home?notebook=${notebookId}`)
          }}
        />
      )}

      {/* Rename dialog */}
      <AnimatePresence>
        {renamingNotebook && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
            onClick={() => !isRenaming && setRenamingNotebook(null)}
          >
            <motion.div
              initial={{ scale: 0.97, opacity: 0, y: 4 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0, y: 4 }}
              transition={{ duration: 0.15 }}
              role="dialog"
              aria-modal="true"
              aria-label={t('notebook.rename')}
              className="w-80 rounded-xl border border-border bg-popover p-5 text-popover-foreground shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="mb-3 text-sm font-semibold">{t('notebook.rename')}</h3>
              <input
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleConfirmRename()
                  if (e.key === 'Escape') setRenamingNotebook(null)
                }}
                className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder={t('notebook.namePlaceholder')}
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  onClick={() => setRenamingNotebook(null)}
                  disabled={isRenaming}
                  className="rounded-md px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={handleConfirmRename}
                  disabled={isRenaming || !renameValue.trim()}
                  className="rounded-md bg-foreground px-3 py-1.5 text-[13px] font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {isRenaming ? '…' : t('notebook.confirmRename')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete confirmation */}
      <AnimatePresence>
        {deletingNotebook && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
            onClick={() => !isDeleting && setDeletingNotebook(null)}
          >
            <motion.div
              initial={{ scale: 0.97, opacity: 0, y: 4 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0, y: 4 }}
              transition={{ duration: 0.15 }}
              className="w-80 rounded-xl border border-border bg-popover p-5 text-popover-foreground shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="mb-1 text-sm font-semibold">{t('notebook.trashTitle')}</h3>
              <p className="mb-4 text-[13px] text-muted-foreground">
                {t('notebook.trashConfirm', { name: deletingNotebook.name }) ||
                  `Move "${deletingNotebook.name}" to trash? You can restore it within 30 days.`}
              </p>
              {getDescendantIds(deletingNotebook.id).length > 0 && (
                <p className="mb-4 rounded-md border border-warning/20 bg-warning/10 px-3 py-2 text-xs text-warning">
                  {t('notebook.trashCascadeWarning', {
                    count: getDescendantIds(deletingNotebook.id).length,
                  }) ||
                    `${getDescendantIds(deletingNotebook.id).length} sub-notebook(s) will also be moved to trash.`}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setDeletingNotebook(null)}
                  disabled={isDeleting}
                  className="rounded-md px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="rounded-md bg-destructive px-3 py-1.5 text-[13px] font-medium text-destructive-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {isDeleting ? '…' : t('notebook.moveToTrash')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
