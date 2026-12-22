'use client'

import { useState, useMemo } from 'react'

import { Trash2, RotateCcw, Search, Info } from 'lucide-react'
import { Note } from '@/lib/types'
import { restoreNote, permanentDeleteNote, emptyTrash } from '@/app/actions/notes'
import { useLanguage } from '@/lib/i18n'
import { formatNoteCalendarDate } from '@/lib/utils/format-localized-date'
import { toast } from 'sonner'
import { useNotebooks } from '@/context/notebooks-context'
import { Button } from '@/components/ui/button'
import { ViewEmpty, segmentedTrackClass, segmentClass } from '@/components/view-header'
import { PaperViewHeader } from '@/components/archive-header'
import { NotebookTile } from '@/components/generated-cover'
import { getNotebookHue, INBOX_HUE } from '@/lib/theme/notebook-colors'
import { VIEW_COLUMN_CLASS, VIEW_FRAME_CLASS } from '@/components/view-header'
import { cn } from '@/lib/utils'

type FilterType = 'all' | 'notes' | 'notebooks'

interface TrashItem {
  id: string
  title: string
  itemType: 'note' | 'notebook'
  deletedAt: string | null
  content?: string
  notesCount?: number
  /** Note: notebook it was in (null = inbox). Notebook: its own colour. */
  notebookId?: string | null
  color?: string | null
}

export function TrashClient({
  initialNotes,
  initialNotebooks,
}: {
  initialNotes: Note[]
  initialNotebooks: any[]
}) {
  const { t, language } = useLanguage()
  const {
    notebooks: liveNotebooks,
    restoreNotebook: restoreNb,
    permanentDeleteNotebook: permDeleteNb,
  } = useNotebooks()

  const [notes, setNotes] = useState(initialNotes)
  const [notebooks, setNotebooks] = useState(initialNotebooks)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterType, setFilterType] = useState<FilterType>('all')
  const [isEmptying, setIsEmptying] = useState(false)

  const items: TrashItem[] = useMemo(() => {
    const all: TrashItem[] = [
      ...notes.map((n) => ({
        id: n.id,
        title: n.title || t('notes.untitled'),
        itemType: 'note' as const,
        deletedAt: (n as any).trashedAt || null,
        content: n.content,
        notebookId: n.notebookId ?? null,
      })),
      ...notebooks.map((nb: any) => ({
        id: nb.id,
        title: nb.name,
        itemType: 'notebook' as const,
        deletedAt: nb.trashedAt || null,
        notesCount: nb._count?.notes ?? 0,
        color: nb.color ?? null,
      })),
    ]

    return all
      .filter((item) => {
        const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase())
        const matchesType =
          filterType === 'all' ||
          (filterType === 'notes' && item.itemType === 'note') ||
          (filterType === 'notebooks' && item.itemType === 'notebook')
        return matchesSearch && matchesType
      })
      .sort((a, b) => {
        const dateA = a.deletedAt ? new Date(a.deletedAt).getTime() : 0
        const dateB = b.deletedAt ? new Date(b.deletedAt).getTime() : 0
        return dateB - dateA
      })
  }, [notes, notebooks, searchQuery, filterType, t])

  const handleRestore = async (item: TrashItem) => {
    try {
      if (item.itemType === 'note') {
        await restoreNote(item.id)
        setNotes((prev) => prev.filter((n) => n.id !== item.id))
      } else {
        await restoreNb(item.id)
        setNotebooks((prev) => prev.filter((nb: any) => nb.id !== item.id))
      }
      toast.success(t('trash.restoreSuccess'))
    } catch {
      toast.error(t('trash.restoreError'))
    }
  }

  const handlePermanentDelete = async (item: TrashItem) => {
    try {
      if (item.itemType === 'note') {
        await permanentDeleteNote(item.id)
        setNotes((prev) => prev.filter((n) => n.id !== item.id))
      } else {
        await permDeleteNb(item.id)
        setNotebooks((prev) => prev.filter((nb: any) => nb.id !== item.id))
      }
      toast.success(t('trash.permanentDeleteSuccess'))
    } catch {
      toast.error(t('trash.deleteError'))
    }
  }

  const handleEmptyTrash = async () => {
    if (!window.confirm(t('trash.emptyTrashConfirm'))) return
    setIsEmptying(true)
    try {
      await emptyTrash()
      setNotes([])
      setNotebooks([])
      toast.success(t('trash.emptyTrashSuccess'))
    } catch {
      toast.error(t('trash.deleteError'))
    } finally {
      setIsEmptying(false)
    }
  }

  const total = notes.length + notebooks.length
  const filterLabels: Record<FilterType, string> = {
    all: t('trash.filterAll'),
    notes: t('nav.notes'),
    notebooks: t('nav.notebooks'),
  }
  const lede =
    total === 0
      ? t('appViews.trash.ledeEmpty')
      : total === 1
        ? t('appViews.trash.ledeOne')
        : t('appViews.trash.ledeMany', { count: total })

  /** Notebook a trashed note came from: live notebooks first, then the ones in the trash. */
  const originOf = (
    notebookId?: string | null,
  ): { id: string; name: string; color?: string | null } | null => {
    if (!notebookId) return null
    return (
      liveNotebooks.find((nb) => nb.id === notebookId) ??
      notebooks.find((nb: any) => nb.id === notebookId) ??
      null
    )
  }

  return (
    <div className="flex min-h-full flex-col bg-background">
      <PaperViewHeader
        title={t('sidebar.trash')}
        lede={lede}
        actions={
          total > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleEmptyTrash}
              disabled={isEmptying}
              className="h-[34px] rounded-full px-3.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" aria-hidden />
              {t('trash.emptyTrash')}
            </Button>
          ) : undefined
        }
      >
        {total > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              className={segmentedTrackClass}
              role="radiogroup"
              aria-label={t('trash.filterAll')}
            >
              {(['all', 'notes', 'notebooks'] as FilterType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={filterType === type}
                  onClick={() => setFilterType(type)}
                  className={segmentClass(filterType === type)}
                >
                  {filterLabels[type]}
                </button>
              ))}
            </div>
            <label className="relative block sm:w-64">
              <span className="sr-only">{t('common.search')}</span>
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="search"
                placeholder={t('common.search')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full rounded-full border border-border bg-card ps-8 pe-3 text-[13px] text-foreground outline-none transition-shadow placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
          </div>
        )}
      </PaperViewHeader>

      <div className={cn('flex-1 pb-20 pt-6', VIEW_FRAME_CLASS)}>
        <div className={VIEW_COLUMN_CLASS.reading}>
          {items.length > 0 ? (
            <>
              <ul className="border-t border-border">
                {items.map((item) => {
                  const preview =
                    item.itemType === 'note' && item.content ? toPlainText(item.content) : ''
                  const origin = item.itemType === 'note' ? originOf(item.notebookId) : null
                  const hue =
                    item.itemType === 'notebook'
                      ? getNotebookHue({ id: item.id, color: item.color })
                      : origin
                        ? getNotebookHue(origin)
                        : INBOX_HUE
                  return (
                    <li
                      key={item.id}
                      className="group relative -mx-3 flex flex-col gap-3 rounded-xl px-3 py-5 transition-colors duration-150 hover:bg-accent/60 motion-reduce:transition-none sm:-mx-4 sm:flex-row sm:items-center sm:gap-5 sm:px-4 after:pointer-events-none after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-border last:after:hidden sm:after:inset-x-4"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-4">
                        {item.itemType === 'notebook' && (
                          <NotebookTile name={item.title} hue={hue} size={40} className="mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          {/* Meta: deletion date, original notebook with its dot */}
                          <div className="mb-1.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                            {item.deletedAt && (
                              <span className="shrink-0">
                                {t('appViews.trash.deletedOn', {
                                  date: formatNoteCalendarDate(item.deletedAt, language),
                                })}
                              </span>
                            )}
                            {item.itemType === 'note' && (
                              <>
                                {item.deletedAt && (
                                  <span aria-hidden className="select-none">
                                    ·
                                  </span>
                                )}
                                <span
                                  aria-hidden
                                  className="size-2 shrink-0 rounded-[3px]"
                                  style={{ background: hue.solid }}
                                />
                                <bdi className="min-w-0 truncate font-sans" dir="auto">
                                  {origin ? origin.name : t('sidebar.inbox')}
                                </bdi>
                              </>
                            )}
                          </div>
                          <p
                            className="break-words font-serif text-[20px] font-normal leading-[1.2] tracking-[-0.01em] text-foreground [overflow-wrap:anywhere]"
                            dir="auto"
                          >
                            {item.title}
                          </p>
                          <p
                            className="mt-1 line-clamp-1 break-words text-[13px] leading-[1.55] text-muted-foreground [overflow-wrap:anywhere]"
                            dir="auto"
                          >
                            {item.itemType === 'notebook'
                              ? t('appViews.trash.notebookNotes', { count: item.notesCount ?? 0 })
                              : preview || t('notes.noContent')}
                          </p>
                        </div>
                      </div>
                      {/* Actions show on hover or focus; always visible on touch screens */}
                      <div className="flex shrink-0 items-center gap-1.5 ps-0 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRestore(item)}
                          className="h-8 rounded-full bg-card px-3"
                        >
                          <RotateCcw className="size-3.5" aria-hidden />
                          {t('trash.restore')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handlePermanentDelete(item)}
                          className="h-8 rounded-full px-3 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          title={t('trash.permanentDelete')}
                          aria-label={`${t('trash.permanentDelete')} · ${item.title}`}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                          {t('appViews.trash.delete')}
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
              {notebooks.length > 0 && (
                <p className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
                  <Info className="size-3.5 shrink-0" aria-hidden />
                  {t('trash.notebookRestoreHint')}
                </p>
              )}
            </>
          ) : total > 0 ? (
            <ViewEmpty
              icon={<Search />}
              title={t('common.noResults')}
              className="border-t border-border"
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}

function toPlainText(html: string): string {
  return html
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[#*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
}
