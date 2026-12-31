'use client'

import { useState, useTransition, useEffect, useRef } from 'react'
import type { Note } from '@/lib/types'
import { getNoteFeedImage, getNoteDisplayTitle, getNoteListExcerpt } from '@/lib/note-preview'
import type { ListDensity } from '@/hooks/use-list-preferences'
import { useLanguage } from '@/lib/i18n'
import { emitNoteChange, type NoteCollectionActions } from '@/lib/note-change-sync'
import { motion, AnimatePresence } from 'motion/react'
import {
  MoreHorizontal,
  Trash2,
  Archive,
  Pin,
  History,
  Pencil,
  Sparkles,
  Loader2,
  Bell,
  FolderOpen,
  ListChecks,
  Image as ImageIcon,
  Link2,
  Users,
} from 'lucide-react'
import { NoteTagPills } from '@/components/note-tag-pills'
import { OpenNoteMark } from '@/components/open-note-mark'
import { useOpenNoteIds } from '@/lib/navigation/note-tabs'
import { useLabelsQuery } from '@/lib/query-hooks'
import { useSession } from 'next-auth/react'
import { getAISettings } from '@/app/actions/ai-settings'
import { generateNoteIllustrationSvg } from '@/app/actions/note-illustration'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { MoveToNotebookPickerPortal } from '@/components/move-to-notebook-picker'
import { deleteNote, toggleArchive, togglePin, updateNote } from '@/app/actions/notes'
import { ReminderDialog } from '@/components/reminder-dialog'
import { useNotebooks } from '@/context/notebooks-context'
import { toast } from 'sonner'
import { ConfirmDeleteNoteDialog } from '@/components/confirm-delete-note-dialog'
import { showNoteTrashedToast } from '@/lib/notes/trash-toast'
import { NoteSelectCheckbox } from '@/components/note-select-checkbox'
import {
  dateTextDirection,
  formatNoteListDate,
  formatNoteTime,
} from '@/lib/utils/format-localized-date'
import { cn } from '@/lib/utils'
import { useHydrated } from '@/lib/use-hydrated'
import { getNotebookHue, INBOX_HUE } from '@/lib/theme/notebook-colors'
import { textDirection } from '@/lib/i18n/languages'

type NotesEditorialViewProps = {
  notes: Note[]
  onOpen: (note: Note, readOnly?: boolean) => void
  notebookName?: string
  onOpenHistory?: (note: Note) => void
  selection?: {
    selectedIds: ReadonlySet<string>
    onToggle: (id: string) => void
  }
  /** Date in the left margin when the `@container/canvas` container is wide enough. */
  dateGutter?: boolean
  /** Notes from several notebooks: colour dot and notebook name in the meta line. */
  showNotebook?: boolean
  /** Comfortable (title and excerpt) or compact (one line per note). */
  density?: ListDensity
  /** Notes grouped by day: the row shows the time, the heading shows the day. */
  timeOnly?: boolean
  /** Reading pane: one click selects, double-click or Enter opens. */
  pane?: { selectedId: string | null; onSelect: (note: Note) => void }
} & NoteCollectionActions

export function EditorialNoteMenu({
  note,
  onOpen,
  onOpenHistory,
  onTogglePin,
  onDeleteNote,
  onArchiveNote,
  onMoveToNotebook,
  onNotePatch,
  aiIllustrationEnabled = false,
  onNoteIllustrationGenerated,
  quickPin = false,
}: {
  note: Note
  onOpen: (note: Note) => void
  onOpenHistory?: (note: Note) => void
  aiIllustrationEnabled?: boolean
  onNoteIllustrationGenerated?: (noteId: string) => void | Promise<void>
  /** "Pin" button next to the menu (hover action bar). */
  quickPin?: boolean
} & NoteCollectionActions) {
  const { t } = useLanguage()
  const { notebooks } = useNotebooks()
  const [, startTransition] = useTransition()
  const [illustrationBusy, setIllustrationBusy] = useState(false)
  const canIllustrate = aiIllustrationEnabled && !getNoteFeedImage(note) && !note.illustrationSvg

  const handleGenerateIllustration = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!canIllustrate || illustrationBusy) return
    setIllustrationBusy(true)
    try {
      const res = await generateNoteIllustrationSvg(note.id, { skipRevalidation: true })
      if (!res.ok) {
        toast.error(res.error)
      } else {
        toast.success(t('notes.illustrationGenerated'))
        await onNoteIllustrationGenerated?.(note.id)
      }
    } finally {
      setIllustrationBusy(false)
    }
  }
  const [showReminder, setShowReminder] = useState(false)
  const [movePickerOpen, setMovePickerOpen] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (onDeleteNote) {
      onDeleteNote(note)
      return
    }
    setConfirmDeleteOpen(true)
  }

  const confirmFallbackDelete = () => {
    startTransition(async () => {
      try {
        await deleteNote(note.id, { skipRevalidation: true })
        emitNoteChange({ type: 'deleted', noteId: note.id, notebookId: note.notebookId })
        showNoteTrashedToast(note, t)
      } catch {
        toast.error(t('general.error'))
      }
    })
  }

  const handleArchive = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (onArchiveNote) {
      onArchiveNote(note)
      return
    }
    startTransition(async () => {
      try {
        await toggleArchive(note.id, !note.isArchived, { skipRevalidation: true })
        emitNoteChange({ type: 'updated', note: { ...note, isArchived: !note.isArchived } })
        toast.success(note.isArchived ? t('notes.unarchived') : t('notes.archived'))
      } catch {
        toast.error(t('general.error'))
      }
    })
  }

  const handlePin = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (onTogglePin) {
      onTogglePin(note)
      return
    }
    startTransition(async () => {
      try {
        const nextPinned = !note.isPinned
        await togglePin(note.id, nextPinned, { skipRevalidation: true })
        emitNoteChange({ type: 'updated', note: { ...note, isPinned: nextPinned } })
      } catch {
        toast.error(t('general.error'))
      }
    })
  }

  const handleMoveToNotebook = (notebookId: string | null) => {
    if (onMoveToNotebook) {
      onMoveToNotebook(note, notebookId)
      return
    }
    startTransition(async () => {
      try {
        await updateNote(note.id, { notebookId }, { skipRevalidation: true })
        emitNoteChange({ type: 'updated', note: { ...note, notebookId } })
        toast.success(t('notebookSuggestion.movedToNotebook'))
      } catch {
        toast.error(t('general.error'))
      }
    })
  }

  const patchReminder = (reminder: Date | null) => {
    startTransition(async () => {
      try {
        await updateNote(note.id, { reminder }, { skipRevalidation: true })
        const patch = { reminder: (reminder?.toISOString() ?? null) as any }
        onNotePatch?.(note.id, patch)
        emitNoteChange({ type: 'updated', note: { ...note, reminder: patch.reminder } as any })
        setShowReminder(false)
      } catch {
        toast.error(t('general.error'))
      }
    })
  }

  return (
    <>
      {quickPin && (
        <button
          type="button"
          onClick={handlePin}
          className="flex size-7 items-center justify-center rounded-[5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:hidden"
          aria-label={note.isPinned ? t('notes.unpin') : t('notes.pin')}
          title={note.isPinned ? t('notes.unpin') : t('notes.pin')}
        >
          <Pin size={14} className={cn(note.isPinned && 'fill-current text-foreground')} />
        </button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
          <button
            ref={menuTriggerRef}
            type="button"
            className="flex size-7 cursor-pointer items-center justify-center rounded-[5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:size-11"
            aria-label={t('notes.moreOptions')}
            title={t('notes.moreOptions')}
          >
            <MoreHorizontal size={15} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-52 max-md:w-60 max-md:[&_[role^=menuitem]]:min-h-11"
        >
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation()
              onOpen(note)
            }}
          >
            <Pencil className="h-4 w-4 me-2 text-muted-foreground" />
            {t('notes.open')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handlePin}>
            <Pin className="h-4 w-4 me-2 text-muted-foreground" />
            {note.isPinned ? t('notes.unpin') : t('notes.pin')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleArchive}>
            <Archive className="h-4 w-4 me-2 text-muted-foreground" />
            {note.isArchived ? t('notes.unarchive') : t('notes.archive')}
          </DropdownMenuItem>
          {onOpenHistory && (
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation()
                onOpenHistory(note)
              }}
            >
              <History className="h-4 w-4 me-2 text-muted-foreground" />
              {t('notes.history')}
            </DropdownMenuItem>
          )}

          {/* Rappel */}
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation()
              setShowReminder(true)
            }}
          >
            <Bell className="h-4 w-4 me-2 text-muted-foreground" />
            {note.reminder ? t('reminder.changeReminder') : t('reminder.setReminder')}
          </DropdownMenuItem>

          {/* Move to a notebook */}
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation()
              setMovePickerOpen(true)
            }}
          >
            <FolderOpen className="h-4 w-4 me-2 text-muted-foreground" />
            {t('notebookSuggestion.moveToNotebook')}
          </DropdownMenuItem>

          {canIllustrate && (
            <DropdownMenuItem onClick={handleGenerateIllustration} disabled={illustrationBusy}>
              {illustrationBusy ? (
                <Loader2 className="h-4 w-4 me-2 animate-spin text-muted-foreground" />
              ) : (
                <Sparkles className="h-4 w-4 me-2 text-ai" />
              )}
              {t('notes.generateIllustration')}
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={handleDelete}
            className="text-destructive focus:text-destructive focus:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4 me-2" />
            {t('notes.delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <MoveToNotebookPickerPortal
        open={movePickerOpen}
        onOpenChange={setMovePickerOpen}
        anchorRef={menuTriggerRef}
        notebooks={notebooks}
        currentNotebookId={note.notebookId}
        onSelect={handleMoveToNotebook}
        align="end"
        preferDropUp
      />

      {/* ReminderDialog lives outside the DropdownMenu to avoid portal conflicts */}
      <ReminderDialog
        open={showReminder}
        onOpenChange={setShowReminder}
        currentReminder={note.reminder ? new Date(note.reminder) : null}
        onSave={(date) => patchReminder(date)}
        onRemove={() => patchReminder(null)}
      />

      <ConfirmDeleteNoteDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        onConfirm={confirmFallbackDelete}
      />
    </>
  )
}

/** Thumbnail on the right, only when the note has a real image. */
function EditorialThumbnail({ note }: { note: Note }) {
  const img = getNoteFeedImage(note)
  const [failed, setFailed] = useState(false)
  if (!img || failed) return null
  return (
    <div className="relative mt-1 hidden aspect-[4/3] w-28 shrink-0 overflow-hidden rounded-[10px] border border-border bg-surface-subtle sm:block">
      <img
        src={img}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
    </div>
  )
}

/**
 * "Reminder today", "Reminder tomorrow", "Reminder Sunday" (within a week), then "Reminder 12 Dec.".
 * Depends on the visitor's time zone: call after hydration only.
 */
function reminderText(
  reminder: Date | string,
  language: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const d = new Date(reminder)
  if (Number.isNaN(d.getTime())) return t('notebookView.signalReminder')
  const now = new Date()
  if (d.getTime() < now.getTime()) return t('notebookView.reminderPast')
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dayDiff = Math.round((startOfDay(d) - startOfDay(now)) / 86_400_000)
  if (dayDiff === 0) return t('notebookView.reminderToday')
  if (dayDiff === 1) return t('notebookView.reminderTomorrow')
  if (dayDiff < 7) {
    try {
      const day = new Intl.DateTimeFormat(language === 'fa' ? 'fa-IR' : language, {
        weekday: 'long',
      }).format(d)
      return t('notebookView.reminderOn', { day })
    } catch {
      /* fall through to the date */
    }
  }
  return t('notebookView.reminderOn', { day: formatNoteListDate(d, language) })
}

/** Small signals on a row: what the note holds, without opening it. Pin and reminder in words. */
function NoteSignals({ note, hideImages = false }: { note: Note; hideImages?: boolean }) {
  const { t, language } = useLanguage()
  const hydrated = useHydrated()
  const images = note.images?.length ?? 0
  const links = note.links?.length ?? 0
  const checks = note.checkItems ?? null
  const done = checks ? checks.filter((c) => c.checked).length : 0
  const reminderActive = Boolean(note.reminder) && !note.isReminderDone
  const items: { key: string; node: React.ReactNode; label: string }[] = []
  const words: { key: string; text: string }[] = []
  if (note.isPinned) words.push({ key: 'pin', text: t('notebookView.signalPinnedText') })
  if (reminderActive && note.reminder) {
    words.push({
      key: 'reminder',
      text: hydrated ? reminderText(note.reminder, language, t) : t('notebookView.signalReminder'),
    })
  }
  if (checks && checks.length > 0) {
    items.push({
      key: 'checks',
      label: t('notebookView.signalChecklist', { done, total: checks.length }),
      node: (
        <span className="inline-flex items-center gap-1">
          <ListChecks size={12} />
          {done}/{checks.length}
        </span>
      ),
    })
  }
  if (images > 0 && !hideImages)
    items.push({
      key: 'images',
      label: t('notebookView.signalImages', { count: images }),
      node: <ImageIcon size={12} />,
    })
  if (links > 0)
    items.push({
      key: 'links',
      label: t('notebookView.signalLinks', { count: links }),
      node: (
        <span className="inline-flex items-center gap-1">
          <Link2 size={12} />
          {links}
        </span>
      ),
    })
  if (note._isShared)
    items.push({ key: 'shared', label: t('sidebar.sharedWithMe'), node: <Users size={12} /> })
  if (note.autoGenerated)
    items.push({
      key: 'ai',
      label: t('sidebar.aiGeneratedNote'),
      node: <Sparkles size={12} className="text-ai" />,
    })
  if (items.length === 0 && words.length === 0) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
      {words.map((w) => (
        <span key={w.key} className="whitespace-nowrap">
          {w.text}
        </span>
      ))}
      {items.map((it) => (
        <span
          key={it.key}
          title={it.label}
          aria-label={it.label}
          role="img"
          className="inline-flex items-center font-mono tabular-nums"
        >
          {it.node}
        </span>
      ))}
    </span>
  )
}

export function NotesEditorialView({
  notes,
  onOpen,
  notebookName,
  onOpenHistory,
  onTogglePin,
  onDeleteNote,
  onArchiveNote,
  onMoveToNotebook,
  onNotePatch,
  onNoteIllustrationGenerated,
  selection,
  dateGutter = false,
  showNotebook = false,
  density = 'comfortable',
  timeOnly = false,
  pane,
}: NotesEditorialViewProps) {
  const { t, language } = useLanguage()
  const { notebooks } = useNotebooks()
  const { data: session } = useSession()
  const { data: allLabels } = useLabelsQuery()
  const hydrated = useHydrated()
  const openNoteIds = useOpenNoteIds()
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

  const compact = density === 'compact'
  const editorialRtl = textDirection(language) === 'rtl'
  const dateDir = dateTextDirection(language)
  const dateLang = language === 'fa' ? 'fa' : language === 'ar' ? 'ar' : undefined

  return (
    <div
      className={cn(
        'w-full min-w-0',
        // The hanging time column needs room on the start side: on wide canvases the rows are
        // indented by its width, so the times line up with the view title (shared template, M10).
        dateGutter && !compact && !pane && '@min-[1120px]/canvas:ps-[7.5rem]',
      )}
    >
      <AnimatePresence initial={false}>
        {notes.map((note: Note, index: number) => {
          const title = getNoteDisplayTitle(note, t('notes.untitled'))
          const excerpt = getNoteListExcerpt(note, title)
          // Grouped by day: the heading says the day, the row says the time.
          // Relative dates ("Today", "Yesterday") depend on the visitor's time zone: client only.
          const dateStr = !hydrated
            ? ''
            : timeOnly
              ? formatNoteTime(note.updatedAt, language)
              : formatNoteListDate(note.updatedAt, language)
          const multi = showNotebook
          const noteNotebook =
            multi && note.notebookId ? notebooks.find((nb) => nb.id === note.notebookId) : null
          const inTab = openNoteIds.has(note.id)
          const hue = noteNotebook ? getNotebookHue(noteNotebook) : INBOX_HUE
          const notebookLabel = noteNotebook ? noteNotebook.name : t('sidebar.inbox')
          // Time / date in the left margin on wide canvases (comfortable rows outside the reading pane).
          const gutter = dateGutter && !notebookName && !multi && !pane && !compact
          const isSelected = selection?.selectedIds.has(note.id) ?? false
          const isActive = pane?.selectedId === note.id
          const handleClick = () => (pane ? pane.onSelect(note) : onOpen(note))

          const meta = (
            <>
              <bdi dir={dateDir} lang={dateLang} className="shrink-0">
                {dateStr}
              </bdi>
              {multi && (
                <>
                  <span className="select-none" aria-hidden>
                    ·
                  </span>
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-[3px]"
                    style={{ background: hue.solid }}
                  />
                  <bdi className="min-w-0 truncate font-sans" dir="auto">
                    {notebookLabel}
                  </bdi>
                </>
              )}
              {!multi && notebookName && !timeOnly && (
                <>
                  <span className="select-none" aria-hidden>
                    ·
                  </span>
                  <bdi className="min-w-0 truncate font-sans" dir="auto">
                    {notebookName}
                  </bdi>
                </>
              )}
            </>
          )

          return (
            <motion.article
              key={note.id}
              data-note-row={note.id}
              initial={hydrated ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={
                hydrated
                  ? { delay: Math.min(index, 12) * 0.015, duration: 0.15, ease: 'easeOut' }
                  : { duration: 0 }
              }
              className={cn(
                'group relative cursor-pointer rounded-lg transition-colors duration-150 motion-reduce:transition-none',
                'hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                compact ? '-mx-2 px-2 py-2' : '-mx-3 px-3 py-4 sm:-mx-4 sm:px-4',
                // Hairline between rows, no box around.
                compact
                  ? 'after:pointer-events-none after:absolute after:inset-x-2 after:bottom-0 after:h-px after:bg-border/70 last:after:hidden'
                  : 'after:pointer-events-none after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-border last:after:hidden sm:after:inset-x-4',
                (isSelected || isActive) && 'bg-accent',
              )}
              onClick={handleClick}
              onDoubleClick={() => pane && onOpen(note)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return
                if (e.key === 'Enter') {
                  e.preventDefault()
                  onOpen(note)
                }
              }}
              onFocus={(e) => {
                if (pane && e.target === e.currentTarget) pane.onSelect(note)
              }}
              aria-current={isActive ? 'true' : undefined}
              tabIndex={0}
              role="button"
              aria-label={inTab ? `${title}, ${t('noteTabs.openHint')}` : title}
            >
              {isActive && (
                <span
                  aria-hidden
                  className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-foreground"
                />
              )}

              {compact ? (
                /* One line: time · title · excerpt · signals · tags */
                <div
                  className="flex min-w-0 items-center gap-3 pe-16"
                  dir={editorialRtl ? 'rtl' : undefined}
                >
                  {selection && (
                    <NoteSelectCheckbox
                      checked={isSelected}
                      onToggle={() => selection.onToggle(note.id)}
                      label={t('notes.selectNote')}
                    />
                  )}
                  <span className="flex w-auto min-w-[5.5rem] shrink-0 items-center gap-1.5 font-mono text-xs max-sm:min-w-[3.25rem] tabular-nums text-muted-foreground">
                    {multi && (
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-[3px]"
                        style={{ background: hue.solid }}
                      />
                    )}
                    <bdi dir={dateDir} lang={dateLang}>
                      {dateStr}
                    </bdi>
                  </span>
                  <span
                    className="min-w-0 max-w-[55%] shrink-0 truncate text-[14px] font-medium text-foreground"
                    dir="auto"
                  >
                    {title}
                  </span>
                  <span
                    className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground"
                    dir="auto"
                  >
                    {excerpt}
                  </span>
                  <OpenNoteMark noteId={note.id} withLabel />
                  <NoteSignals note={note} />
                  <NoteTagPills
                    labelNames={note.labels}
                    allLabels={allLabels || []}
                    max={2}
                    className="hidden shrink-0 flex-nowrap @min-[760px]/canvas:flex"
                  />
                </div>
              ) : (
                <div className="flex min-w-0 items-start gap-5">
                  <div className="min-w-0 flex-1">
                    <div
                      className={cn(
                        'mb-1.5 flex min-w-0 items-center gap-1.5 pe-16 font-mono text-xs tabular-nums text-muted-foreground',
                        gutter &&
                          '@min-[1120px]/canvas:absolute @min-[1120px]/canvas:-start-[7.5rem] @min-[1120px]/canvas:top-[1.375rem] @min-[1120px]/canvas:mb-0 @min-[1120px]/canvas:w-24 @min-[1120px]/canvas:justify-end @min-[1120px]/canvas:pe-0',
                      )}
                      dir={editorialRtl ? 'rtl' : 'ltr'}
                    >
                      {meta}
                    </div>

                    <h2
                      className={cn(
                        'flex items-start gap-2.5 pe-16 font-serif font-normal leading-[1.2] tracking-[-0.01em] text-foreground',
                        pane ? 'text-[19px]' : 'text-[22px]',
                      )}
                    >
                      {selection && (
                        <span className="mt-1 flex shrink-0">
                          <NoteSelectCheckbox
                            checked={isSelected}
                            onToggle={() => selection.onToggle(note.id)}
                            label={t('notes.selectNote')}
                          />
                        </span>
                      )}
                      <span className="min-w-0 break-words [overflow-wrap:anywhere]" dir="auto">
                        {title}
                      </span>
                    </h2>

                    {excerpt ? (
                      <p
                        className="mt-1.5 line-clamp-2 max-w-[72ch] break-words text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]"
                        dir="auto"
                      >
                        {excerpt}
                      </p>
                    ) : null}

                    {note.labels?.length || hasSignals(note, !pane) || inTab ? (
                      <div
                        className={cn(
                          'mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5',
                          // Only the mark, which a phone does not show: no empty line there.
                          !note.labels?.length && !hasSignals(note, !pane) && 'max-md:hidden',
                        )}
                      >
                        <OpenNoteMark noteId={note.id} withLabel />
                        <NoteSignals note={note} hideImages={!pane} />
                        <NoteTagPills
                          labelNames={note.labels}
                          allLabels={allLabels || []}
                          max={3}
                        />
                      </div>
                    ) : null}
                  </div>

                  {!pane && <EditorialThumbnail note={note} />}
                </div>
              )}

              {/* Actions on hover / focus; always visible on touch screens */}
              <div
                className={cn(
                  'absolute end-2 flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none sm:end-3 [@media(hover:none)]:border-transparent [@media(hover:none)]:bg-transparent [@media(hover:none)]:opacity-100',
                  compact ? 'top-1/2 -translate-y-1/2' : 'top-3',
                )}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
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
            </motion.article>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

function hasSignals(note: Note, ignoreImages = false): boolean {
  return Boolean(
    note.isPinned ||
    (note.reminder && !note.isReminderDone) ||
    note.checkItems?.length ||
    (!ignoreImages && note.images?.length) ||
    note.links?.length ||
    note._isShared ||
    note.autoGenerated,
  )
}
