'use client'

import { useMemo, useState, Fragment } from 'react'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import type { Note } from '@/lib/types'
import type {
  ColumnFilter,
  ColumnSort,
  NotebookSchemaPayload,
  NotePropertyValues,
} from '@/lib/structured-views/types'
import {
  filterNotesWithProperties,
  sortNotesWithProperties,
} from '@/lib/structured-views/property-utils'
import { PropertyValueEditor } from './property-value-editor'
import { getNoteDisplayTitle } from '@/lib/note-preview'
import { useLanguage } from '@/lib/i18n'
import { formatAbsoluteDateLocalized } from '@/lib/utils/format-localized-date'
import { enUS, fr, faIR } from 'date-fns/locale'
import {
  ChevronDown,
  ChevronUp,
  Filter,
  Trash2,
  Sparkles,
  Brain,
  Loader2,
  Link2,
  Sigma,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { openNotePeek } from '@/lib/note-peek-sync'

const localeMap: Record<string, any> = {
  en: enUS,
  fr,
  fa: faIR,
}

function getDateLocale(lang: string) {
  return localeMap[lang] || enUS
}

const getBestFallbackKeyword = (title: string): string => {
  const STOP_WORDS = new Set([
    'dans',
    'avec',
    'pour',
    'plus',
    'tout',
    'tous',
    'cette',
    'ceux',
    'mais',
    'sans',
    'faire',
    'fait',
    'comme',
    'sont',
    'ont',
    'etaient',
    'etait',
    'sujet',
    'fiche',
    'page',
    'note',
    'notes',
    'guide',
    'guides',
    'projet',
    'projets',
    'test',
    'tests',
    'demo',
    'base',
    'bases',
    'donnee',
    'donnees',
    'tableau',
    'tableaux',
    'quel',
    'quels',
    'quelle',
    'quelles',
    'about',
    'with',
    'from',
    'that',
    'this',
    'your',
    'have',
    'were',
    'was',
    'project',
    'projects',
    'test',
    'tests',
    'page',
    'pages',
    'file',
    'files',
    'some',
    'more',
    'their',
    'them',
    'they',
    'what',
    'which',
    'where',
    'when',
    'how',
    'who',
    'why',
  ])

  const words = title
    .toLowerCase()
    .split(/[^\p{L}\d]+/u)
    .filter((w) => w.length > 3 && !STOP_WORDS.has(w))

  if (words.length === 0) return ''
  words.sort((a, b) => b.length - a.length)
  return words[0]
}

type NotesStructuredTableProps = {
  notes: Note[]
  schema: NotebookSchemaPayload
  noteValues: Record<string, NotePropertyValues>
  onOpen: (note: Note) => void
  onPropertyChange: (noteId: string, propertyId: string, value: unknown) => void
  onDeleteProperty?: (propertyId: string) => Promise<void>
}

export function NotesStructuredTable({
  notes,
  schema,
  noteValues,
  onOpen,
  onPropertyChange,
  onDeleteProperty,
}: NotesStructuredTableProps) {
  const { t, language } = useLanguage()
  const untitled = t('notes.untitled')
  const [sort, setSort] = useState<ColumnSort>({ propertyId: 'updatedAt', direction: 'desc' })
  const [filterPropId, setFilterPropId] = useState<string | null>(null)
  const [filterOp, setFilterOp] = useState<ColumnFilter['operator']>('contains')
  const [filterValue, setFilterValue] = useState('')
  const [propertyToDelete, setPropertyToDelete] = useState<{ id: string; name: string } | null>(
    null,
  )
  const [deletingProperty, setDeletingProperty] = useState(false)
  const [calcTypes, setCalcTypes] = useState<
    Record<string, 'none' | 'sum' | 'avg' | 'min' | 'max' | 'count'>
  >({})

  // Memory Echo states
  // Memory Echo sends the note to an AI service: no button and no call without the user's consent (R12).
  const { hasAiConsent } = useAiConsent()
  const [activeEchoNoteId, setActiveEchoNoteId] = useState<string | null>(null)
  const [echoLoading, setEchoLoading] = useState(false)
  const [echoError, setEchoError] = useState<string | null>(null)
  const [echoConnections, setEchoConnections] = useState<
    Array<{ noteId: string; title: string; similarity?: number }>
  >([])

  const handleFetchRealEcho = async (noteId: string) => {
    if (activeEchoNoteId === noteId) {
      setActiveEchoNoteId(null)
      setEchoConnections([])
      setEchoError(null)
      return
    }
    setActiveEchoNoteId(noteId)
    setEchoLoading(true)
    setEchoConnections([])
    setEchoError(null)

    try {
      if (!hasAiConsent) {
        setEchoLoading(false)
        setActiveEchoNoteId(null)
        return
      }

      // Fetch connections
      const res = await fetch(`/api/ai/echo/connections?noteId=${noteId}&limit=5`)

      if (res.status === 403) {
        setEchoError(t('structuredViewBlock.echoConsentRequired'))
        setEchoLoading(false)
        return
      }

      const json = await res.json()

      if (json.connections && Array.isArray(json.connections) && json.connections.length > 0) {
        setEchoConnections(json.connections)
      } else {
        // No precomputed connection: fall back to a live text search
        const targetNote = notes.find((n) => n.id === noteId)
        const q = (targetNote?.title || '').trim()

        if (!q) {
          setEchoError(t('structuredViewBlock.echoNoContent'))
          setEchoLoading(false)
          return
        }

        const fallbackRes = await fetch(`/api/notes?search=${encodeURIComponent(q)}&limit=5`)
        const fallbackJson = await fallbackRes.json()

        let filteredNotes =
          fallbackJson.success && Array.isArray(fallbackJson.data)
            ? fallbackJson.data.filter((n: any) => n.id !== noteId)
            : []

        if (filteredNotes.length === 0) {
          // Fallback to searching significant words if full title matches nothing else
          const fallbackWord = getBestFallbackKeyword(q)
          if (fallbackWord) {
            const resFallback = await fetch(
              `/api/notes?search=${encodeURIComponent(fallbackWord)}&limit=5`,
            )
            const jsonFallback = await resFallback.json()
            if (jsonFallback.success && Array.isArray(jsonFallback.data)) {
              filteredNotes = jsonFallback.data.filter((n: any) => n.id !== noteId)
            }
          }
        }

        if (filteredNotes.length === 0) {
          setEchoError(t('structuredViewBlock.echoNoSimilar', { query: q }))
        } else {
          setEchoConnections(
            filteredNotes.map((n: any) => ({
              noteId: n.id,
              title: n.title || t('common.untitled'),
            })),
          )
        }
      }
    } catch (e) {
      console.error(e)
      setEchoError(t('structuredViewBlock.echoSearchError'))
    } finally {
      setEchoLoading(false)
    }
  }

  const filters: ColumnFilter[] = useMemo(() => {
    if (!filterPropId) return []
    return [{ propertyId: filterPropId, operator: filterOp, value: filterValue }]
  }, [filterPropId, filterOp, filterValue])

  const displayed = useMemo(() => {
    const filtered = filterNotesWithProperties(notes, noteValues, filters, schema.properties)
    return sortNotesWithProperties(filtered, noteValues, sort, schema.properties)
  }, [notes, noteValues, filters, sort, schema.properties])

  const numberProperties = schema.properties.filter((p) => p.type === 'number')

  const calculations = useMemo(() => {
    const result: Record<string, { value: string | null; type: string }> = {}
    for (const prop of schema.properties) {
      const calcType = calcTypes[prop.id] || (prop.type === 'number' ? 'sum' : 'count')
      if (calcType === 'none') {
        result[prop.id] = { value: null, type: 'none' }
        continue
      }

      const values = displayed
        .map((n) => noteValues[n.id]?.[prop.id])
        .filter((v) => v !== null && v !== undefined && v !== '')

      if (prop.type === 'number') {
        const nums = values.map((v) => parseFloat(String(v))).filter((n) => !isNaN(n))
        if (nums.length === 0) {
          result[prop.id] = { value: null, type: calcType }
          continue
        }
        if (calcType === 'sum')
          result[prop.id] = { value: formatNum(nums.reduce((a, b) => a + b, 0)), type: 'sum' }
        else if (calcType === 'avg')
          result[prop.id] = {
            value: formatNum(nums.reduce((a, b) => a + b, 0) / nums.length),
            type: 'avg',
          }
        else if (calcType === 'min')
          result[prop.id] = { value: formatNum(Math.min(...nums)), type: 'min' }
        else if (calcType === 'max')
          result[prop.id] = { value: formatNum(Math.max(...nums)), type: 'max' }
        else if (calcType === 'count')
          result[prop.id] = { value: String(nums.length), type: 'count' }
      } else {
        result[prop.id] = {
          value: calcType === 'count' ? String(values.length) : null,
          type: calcType,
        }
      }
    }
    return result
  }, [displayed, noteValues, schema.properties, calcTypes])

  function formatNum(n: number): string {
    return Number.isInteger(n) ? String(n) : n.toFixed(2)
  }

  function cycleCalcType(propId: string, propType: string) {
    const current = calcTypes[propId] || (propType === 'number' ? 'sum' : 'count')
    const numberCycle: Array<typeof current> = ['sum', 'avg', 'min', 'max', 'count', 'none']
    const otherCycle: Array<typeof current> = ['count', 'none']
    const cycle = propType === 'number' ? numberCycle : otherCycle
    const nextIdx = (cycle.indexOf(current) + 1) % cycle.length
    setCalcTypes((prev) => ({ ...prev, [propId]: cycle[nextIdx] }))
  }

  const calcLabel = (type: string): string => {
    const labels: Record<string, string> = {
      sum: 'Σ',
      avg: 'x̄',
      min: 'min',
      max: 'max',
      count: '#',
      none: '',
    }
    return labels[type] || ''
  }

  const toggleSort = (propertyId: ColumnSort['propertyId']) => {
    setSort((prev) =>
      prev.propertyId === propertyId
        ? { propertyId, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { propertyId, direction: 'asc' },
    )
  }

  const SortIcon = ({ field }: { field: ColumnSort['propertyId'] }) =>
    sort.propertyId !== field ? null : sort.direction === 'asc' ? (
      <ChevronUp size={12} />
    ) : (
      <ChevronDown size={12} />
    )

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <Filter size={14} className="text-muted-foreground" aria-hidden />
        <select
          value={filterPropId ?? ''}
          onChange={(e) => setFilterPropId(e.target.value || null)}
          className="h-7 rounded-md border border-border bg-background px-2 text-[13px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">{t('structuredViews.noFilter')}</option>
          <option value="title">{t('notes.tableTitle')}</option>
          {schema.properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {filterPropId && (
          <>
            <select
              value={filterOp}
              onChange={(e) => setFilterOp(e.target.value as ColumnFilter['operator'])}
              className="h-7 rounded-md border border-border bg-background px-2 text-[13px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="contains">{t('structuredViews.filterContains')}</option>
              <option value="equals">{t('structuredViews.filterEquals')}</option>
              <option value="empty">{t('structuredViews.filterEmpty')}</option>
            </select>
            {filterOp !== 'empty' && (
              <input
                value={filterValue}
                onChange={(e) => setFilterValue(e.target.value)}
                className="h-7 rounded-md border border-border bg-background px-2 text-[13px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-[120px] placeholder:text-faint-foreground"
                placeholder={t('structuredViews.filterValue')}
              />
            )}
          </>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[800px] border-collapse text-start">
          <thead>
            <tr className="border-b border-border">
              <th
                className="h-9 w-[22%] cursor-pointer px-3 text-start text-xs font-medium text-muted-foreground hover:text-foreground"
                onClick={() => toggleSort('title')}
              >
                <span className="inline-flex items-center gap-1">
                  {t('notes.tableTitle')} <SortIcon field="title" />
                </span>
              </th>
              {schema.properties.map((p) => (
                <th
                  key={p.id}
                  className="group/col h-9 px-3 text-start text-xs font-medium text-muted-foreground"
                >
                  <span className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleSort(p.id)}
                      className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                    >
                      {p.name} <SortIcon field={p.id} />
                    </button>
                    {onDeleteProperty && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setPropertyToDelete({ id: p.id, name: p.name })
                        }}
                        className="shrink-0 rounded p-0.5 opacity-0 transition-opacity group-hover/col:opacity-100 focus-visible:opacity-100 hover:text-destructive [@media(hover:none)]:opacity-100"
                        title={t('structuredViews.deleteProperty')}
                        aria-label={t('structuredViews.deleteProperty')}
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </span>
                </th>
              ))}
              <th
                className="h-9 w-[12%] cursor-pointer px-3 text-start text-xs font-medium text-muted-foreground hover:text-foreground"
                onClick={() => toggleSort('updatedAt')}
              >
                <span className="inline-flex items-center gap-1">
                  {t('notes.tableModified')} <SortIcon field="updatedAt" />
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {displayed.map((note) => {
              const vals = noteValues[note.id] ?? {}
              return (
                <Fragment key={note.id}>
                  <tr
                    key={note.id}
                    className="group transition-colors duration-150 hover:bg-accent/60"
                  >
                    <td className="px-3 py-2 align-middle">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpen(note)}
                          className="max-w-[220px] shrink-0 truncate rounded-sm text-start text-sm font-medium text-foreground hover:underline hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          dir="auto"
                        >
                          {getNoteDisplayTitle(note, untitled)}
                        </button>

                        {hasAiConsent && (
                          <button
                            type="button"
                            onClick={() => handleFetchRealEcho(note.id)}
                            className={cn(
                              'flex shrink-0 items-center justify-center rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 max-md:size-11',
                              activeEchoNoteId === note.id
                                ? 'bg-ai-soft text-ai opacity-100'
                                : 'text-muted-foreground hover:bg-ai-soft hover:text-ai',
                            )}
                            title={t('structuredViews.semanticResonances')}
                            aria-label={t('structuredViews.semanticResonances')}
                            aria-expanded={activeEchoNoteId === note.id}
                          >
                            <Sparkles
                              size={11}
                              className={activeEchoNoteId === note.id ? 'animate-pulse' : ''}
                              aria-hidden
                            />
                          </button>
                        )}
                      </div>
                    </td>
                    {schema.properties.map((p) => (
                      <td
                        key={p.id}
                        className="px-3 py-1.5 align-top"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="min-w-[100px] max-w-[180px]">
                          <PropertyValueEditor
                            property={p}
                            value={vals[p.id]}
                            compact
                            onChange={(v) => onPropertyChange(note.id, p.id, v)}
                          />
                        </div>
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-3 py-2 align-middle font-mono text-xs tabular-nums text-muted-foreground">
                      {formatAbsoluteDateLocalized(
                        new Date(note.updatedAt),
                        language,
                        'MMM d, yyyy',
                        getDateLocale(language),
                      )}
                    </td>
                  </tr>

                  {/* Memory Echo collapsible details */}
                  {activeEchoNoteId === note.id && (
                    <tr className="bg-surface-subtle">
                      <td colSpan={schema.properties.length + 3} className="px-4 py-3.5">
                        <div className="space-y-3 animate-in slide-in-from-top-1 duration-200">
                          <div className="flex items-center justify-between text-xs font-medium text-foreground">
                            <span className="flex items-center gap-1.5 text-ai">
                              <Brain className="h-3.5 w-3.5" />
                              {t('structuredViewBlock.echoPopoverTitle')}
                            </span>
                            <button
                              onClick={() => {
                                setActiveEchoNoteId(null)
                                setEchoConnections([])
                              }}
                              className="text-xs text-muted-foreground hover:text-foreground hover:underline transition-colors"
                            >
                              {t('general.close')}
                            </button>
                          </div>

                          {echoLoading ? (
                            <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-ai" />
                              <span>{t('structuredViewBlock.echoLoading')}</span>
                            </div>
                          ) : echoError ? (
                            <p className="text-xs text-muted-foreground/90 font-medium py-1">
                              {echoError}
                            </p>
                          ) : echoConnections.length === 0 ? (
                            <p className="text-xs text-muted-foreground italic py-1">
                              {t('structuredViewBlock.noEchoFound')}
                            </p>
                          ) : (
                            <div className="space-y-2">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-2xl">
                                {echoConnections.map((conn) => (
                                  <div
                                    key={conn.noteId}
                                    className="group flex items-center justify-between gap-2 rounded-lg border border-border bg-card p-2.5 text-start text-xs transition-colors hover:border-foreground/15"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => openNotePeek({ noteId: conn.noteId })}
                                      className="flex-1 truncate text-start font-medium text-foreground transition-colors hover:text-ai"
                                    >
                                      {conn.title}
                                    </button>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          window.dispatchEvent(
                                            new CustomEvent('memento-insert-citation', {
                                              detail: {
                                                noteId: conn.noteId,
                                                noteTitle: conn.title || t('common.untitled'),
                                                excerpt: '',
                                                atEnd: false,
                                              },
                                            }),
                                          )
                                        }}
                                        className="rounded p-1 text-muted-foreground transition-colors hover:bg-ai-soft hover:text-ai"
                                        title={t('structuredViewBlock.echoInsertLink')}
                                      >
                                        <Link2 className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="flex items-center gap-0.5 rounded-md bg-ai-soft px-2 py-0.5 font-mono text-xs tabular-nums text-ai">
                                        {conn.similarity === undefined
                                          ? t('structuredViewBlock.echoKeyword')
                                          : `${Math.round(conn.similarity * 100)}%`}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
          {numberProperties.length > 0 && (
            <tfoot>
              <tr className="border-t border-border">
                <td className="px-3 py-2 text-xs font-medium text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Sigma size={12} />
                    {t('structuredViews.calculations')}
                  </span>
                </td>
                {schema.properties.map((p) => {
                  const calc = calculations[p.id]
                  if (!calc || calc.value === null) {
                    return (
                      <td key={p.id} className="px-3 py-2 text-xs text-faint-foreground">
                        —
                      </td>
                    )
                  }
                  return (
                    <td key={p.id} className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => cycleCalcType(p.id, p.type)}
                        className="font-mono text-xs tabular-nums text-foreground transition-colors hover:text-primary"
                        title={t('structuredViews.calcClickToChange')}
                      >
                        <span className="me-1 text-muted-foreground">{calcLabel(calc.type)}</span>
                        {calc.value}
                      </button>
                    </td>
                  )
                })}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
        {displayed.length === 0 && (
          <p className="text-center py-8 text-muted-foreground text-sm">
            {t('structuredViews.noMatchingNotes')}
          </p>
        )}
      </div>

      <AlertDialog
        open={Boolean(propertyToDelete)}
        onOpenChange={(open) => {
          if (!open) setPropertyToDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('structuredViews.deletePropertyTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('structuredViews.deletePropertyConfirm', { name: propertyToDelete?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingProperty}>{t('general.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingProperty || !propertyToDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (e) => {
                e.preventDefault()
                if (!propertyToDelete || !onDeleteProperty) return
                setDeletingProperty(true)
                try {
                  await onDeleteProperty(propertyToDelete.id)
                  if (filterPropId === propertyToDelete.id) setFilterPropId(null)
                  setPropertyToDelete(null)
                } finally {
                  setDeletingProperty(false)
                }
              }}
            >
              {t('structuredViews.deleteProperty')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
