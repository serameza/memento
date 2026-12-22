'use client'

import { useEffect, useState, useMemo, useCallback, Fragment } from 'react'
import { useRouter } from 'next/navigation'
import { useNotebookSchema } from '@/hooks/use-notebook-schema'
import { useNotebooks } from '@/context/notebooks-context'
import { useLanguage } from '@/lib/i18n'
import type { Editor } from '@tiptap/core'
import type { Note } from '@/lib/types'
import { StructuredViewsContainer } from '@/components/structured-views/structured-views-container'
import {
  LayoutGrid,
  Table,
  ExternalLink,
  Loader2,
  AlertCircle,
  Plus,
  Trash2,
  FolderPlus,
  Sparkles,
  BarChart3,
  Brain,
  Link2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { openNotePeek } from '@/lib/note-peek-sync'
import { textDirection } from '@/lib/i18n/languages'

interface LocalColumn {
  id: string
  name: string
  type: 'text' | 'checkbox' | 'select'
  options?: string[]
}

interface LocalRow {
  id: string
  values: Record<string, any>
}

interface StructuredViewBlockEmbedProps {
  notebookId: string | null
  displayMode: 'table' | 'gallery'
  isLocal: boolean
  localColumnsJson: string
  localRowsJson: string
  updateAttributes: (attrs: Record<string, any>) => void
  editor: Editor
}

export function StructuredViewBlockEmbed({
  notebookId,
  displayMode,
  isLocal,
  localColumnsJson,
  localRowsJson,
  updateAttributes,
  editor,
}: StructuredViewBlockEmbedProps) {
  const { t, language } = useLanguage()
  const router = useRouter()
  const { notebooks, refreshNotebooks } = useNotebooks()

  const [showAnalytics, setShowAnalytics] = useState(false)
  const [activeEchoRowId, setActiveEchoRowId] = useState<string | null>(null)
  const [echoLoading, setEchoLoading] = useState(false)
  const [echoError, setEchoError] = useState<string | null>(null)
  const [echoConnections, setEchoConnections] = useState<
    Array<{
      noteId: string
      title: string
      similarity: number
      updatedAt?: string
      isTextMatch?: boolean
    }>
  >([])

  // Parse local database data
  const localColumns: LocalColumn[] = useMemo(() => {
    try {
      return JSON.parse(localColumnsJson || '[]')
    } catch {
      return []
    }
  }, [localColumnsJson])

  const localRows: LocalRow[] = useMemo(() => {
    try {
      return JSON.parse(localRowsJson || '[]')
    } catch {
      return []
    }
  }, [localRowsJson])

  // State for notebook creation from local DB
  const [converting, setConverting] = useState(false)
  const [newNotebookName, setNewNotebookName] = useState('')
  const [showConvertModal, setShowConvertModal] = useState(false)

  const effectiveNotebookId = useMemo(() => {
    return (
      notebookId ||
      ((editor.storage as any).structuredViewBlock?.notebookId as string | null) ||
      null
    )
  }, [notebookId, (editor.storage as any).structuredViewBlock?.notebookId])

  // Get current notebook info for visual style and naming
  const currentNotebook = useMemo(() => {
    return notebooks.find((n) => n.id === effectiveNotebookId)
  }, [notebooks, effectiveNotebookId])

  // Schema state hook
  const schemaHook = useNotebookSchema(effectiveNotebookId)

  // Fetch notebook notes
  const [notes, setNotes] = useState<Note[]>([])
  const [notesLoading, setNotesLoading] = useState(false)
  const [notesError, setNotesError] = useState<string | null>(null)

  const fetchNotes = useCallback(async () => {
    if (isLocal || !effectiveNotebookId) {
      setNotes([])
      return
    }
    setNotesLoading(true)
    setNotesError(null)
    try {
      const res = await fetch(`/api/notes?notebookId=${effectiveNotebookId}&limit=50`)
      const json = await res.json()
      if (json.success && Array.isArray(json.data)) {
        setNotes(json.data)
      } else {
        setNotesError(t('structuredViewBlock.loadError'))
      }
    } catch (e) {
      setNotesError(e instanceof Error ? e.message : t('structuredViewBlock.notesLoadError'))
    } finally {
      setNotesLoading(false)
    }
  }, [effectiveNotebookId, isLocal, t])

  useEffect(() => {
    void fetchNotes()
  }, [fetchNotes])

  // Handle mode switch between Table and Gallery
  const setMode = (mode: 'table' | 'gallery') => {
    updateAttributes({ displayMode: mode })
  }

  // Handle open note from the embedded view (using split peek)
  const handleOpenNote = (note: Note) => {
    openNotePeek({ noteId: note.id })
  }

  // Reload action for retry
  const handleRetry = () => {
    void schemaHook.reload()
    void fetchNotes()
  }

  // ----------------------------------------------------
  // LOCAL DATABASE ACTIONS (Notion-like inline table)
  // ----------------------------------------------------
  const updateLocalData = (cols: LocalColumn[], rows: LocalRow[]) => {
    updateAttributes({
      localColumnsJson: JSON.stringify(cols),
      localRowsJson: JSON.stringify(rows),
    })
  }

  const addLocalColumn = () => {
    const newId = `col-${Date.now()}`
    const newCol: LocalColumn = {
      id: newId,
      name: t('structuredViewBlock.propertyName', { index: localColumns.length + 1 }),
      type: 'text',
    }
    const updatedCols = [...localColumns, newCol]
    const updatedRows = localRows.map((row) => ({
      ...row,
      values: { ...row.values, [newId]: '' },
    }))
    updateLocalData(updatedCols, updatedRows)
    toast.success(t('structuredViewBlock.columnAdded'))
  }

  const deleteLocalColumn = (colId: string) => {
    const updatedCols = localColumns.filter((c) => c.id !== colId)
    const updatedRows = localRows.map((row) => {
      const nextValues = { ...row.values }
      delete nextValues[colId]
      return { ...row, values: nextValues }
    })
    updateLocalData(updatedCols, updatedRows)
    toast.success(t('structuredViewBlock.columnRemoved'))
  }

  const updateLocalColumnName = (colId: string, name: string) => {
    const updatedCols = localColumns.map((c) => (c.id === colId ? { ...c, name } : c))
    updateLocalData(updatedCols, localRows)
  }

  const updateLocalColumnType = (colId: string, type: 'text' | 'checkbox' | 'select') => {
    const updatedCols = localColumns.map((c) => {
      if (c.id === colId) {
        const next: LocalColumn = { ...c, type }
        if (type === 'select') {
          next.options = [
            t('structuredViewBlock.defaultOption1'),
            t('structuredViewBlock.defaultOption2'),
          ]
        } else {
          delete next.options
        }
        return next
      }
      return c
    })

    // Reset values for rows to match type
    const updatedRows = localRows.map((row) => {
      const nextValues = { ...row.values }
      if (type === 'checkbox') {
        nextValues[colId] = false
      } else {
        nextValues[colId] = ''
      }
      return { ...row, values: nextValues }
    })

    updateLocalData(updatedCols, updatedRows)
  }

  const updateLocalColumnOptions = (colId: string, optionsText: string) => {
    const options = optionsText
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean)
    const updatedCols = localColumns.map((c) => (c.id === colId ? { ...c, options } : c))
    updateLocalData(updatedCols, localRows)
  }

  const addLocalRow = () => {
    const newId = `row-${Date.now()}`
    const newValues: Record<string, any> = {}
    localColumns.forEach((c) => {
      newValues[c.id] = c.type === 'checkbox' ? false : ''
    })
    const newRow: LocalRow = {
      id: newId,
      values: newValues,
    }
    updateLocalData(localColumns, [...localRows, newRow])
  }

  const deleteLocalRow = (rowId: string) => {
    updateLocalData(
      localColumns,
      localRows.filter((r) => r.id !== rowId),
    )
  }

  const updateLocalCellValue = (rowId: string, colId: string, value: any) => {
    const updatedRows = localRows.map((row) => {
      if (row.id === rowId) {
        return {
          ...row,
          values: { ...row.values, [colId]: value },
        }
      }
      return row
    })
    updateLocalData(localColumns, updatedRows)
  }

  // ----------------------------------------------------
  // CONVERT LOCAL DATABASE TO DYNAMIC NOTEBOOK VIEW
  // ----------------------------------------------------
  const handleConvertToNotebook = async () => {
    const name = newNotebookName.trim()
    if (!name) {
      toast.error(t('structuredViewBlock.convertNotebookNameRequired'))
      return
    }
    setConverting(true)
    try {
      // 1. Create Notebook
      const createNbRes = await fetch('/api/notebooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, color: '#A47148', order: 0 }),
      })
      const createdNbJson = await createNbRes.json()
      if (!createNbRes.ok || !createdNbJson.success) {
        throw new Error(createdNbJson.error || t('structuredViewBlock.convertNotebookError'))
      }
      const newNotebook = createdNbJson.data

      // 2. Enable Structured Mode (Creates schema)
      const enableSchemaRes = await fetch(`/api/notebooks/${newNotebook.id}/schema`, {
        method: 'POST',
      })
      const schemaJson = await enableSchemaRes.json()
      if (!enableSchemaRes.ok || !schemaJson.success) {
        throw new Error(schemaJson.error || t('structuredViewBlock.convertSchemaError'))
      }

      // 3. Add properties matching columns
      const columnMapping: Record<string, string> = {} // maps local col ID to prisma prop ID
      for (const col of localColumns) {
        // Skip title/name column since Note already has a title field
        if (col.id === 'col-title') continue

        const propRes = await fetch(`/api/notebooks/${newNotebook.id}/schema`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'addProperty',
            name: col.name,
            type: col.type,
            options: col.options || [],
          }),
        })
        const propJson = await propRes.json()
        if (!propRes.ok || !propJson.success) {
          throw new Error(propJson.error || t('structuredViewBlock.convertPropertyError'))
        }
        // Find added property ID in the updated schema
        const addedProp = propJson.data.schema.properties.find((p: any) => p.name === col.name)
        if (addedProp) {
          columnMapping[col.id] = addedProp.id
        }
      }

      // 4. Create Notes for each row
      for (const row of localRows) {
        const titleVal = row.values['col-title'] || t('structuredViewBlock.untitled')
        const noteRes = await fetch('/api/notes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: titleVal,
            notebookId: newNotebook.id,
            content: '',
          }),
        })
        const noteJson = await noteRes.json()
        if (!noteRes.ok || !noteJson.success) {
          throw new Error(t('structuredViewBlock.convertNoteError'))
        }
        const createdNote = noteJson.data

        // Associate cell values to properties
        const propertiesPayload: Record<string, any> = {}
        for (const [colId, propId] of Object.entries(columnMapping)) {
          propertiesPayload[propId] = row.values[colId]
        }

        if (Object.keys(propertiesPayload).length > 0) {
          await fetch(`/api/notes/${createdNote.id}/properties`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ properties: propertiesPayload }),
          })
        }
      }

      // 5. Update block attributes to point to the new notebook
      updateAttributes({
        notebookId: newNotebook.id,
        isLocal: false,
        localColumnsJson: '[]',
        localRowsJson: '[]',
      })

      await refreshNotebooks()
      toast.success(t('structuredViewBlock.convertSuccess'))
      setShowConvertModal(false)
    } catch (e) {
      console.error(e)
      toast.error(e instanceof Error ? e.message : t('structuredViewBlock.convertGenericError'))
    } finally {
      setConverting(false)
    }
  }

  // Dynamic colors for select pill badges
  const getOptionColor = useCallback((text: string) => {
    if (!text)
      return { style: { backgroundColor: 'var(--muted)', color: 'var(--muted-foreground)' } }
    let hash = 0
    for (let i = 0; i < text.length; i++) {
      hash = text.charCodeAt(i) + ((hash << 5) - hash)
    }
    const h = Math.abs(hash) % 360
    return {
      style: {
        backgroundColor: `hsla(${h}, 45%, 50%, 0.12)`,
        color: `color-mix(in oklab, hsl(${h}, 60%, 45%) 70%, var(--foreground))`,
      },
    }
  }, [])

  // Fetch echo connections for a local row by search (simulated similarity)
  const handleToggleLocalEcho = async (rowId: string, titleVal: string) => {
    if (activeEchoRowId === rowId) {
      setActiveEchoRowId(null)
      setEchoConnections([])
      setEchoError(null)
      return
    }
    setActiveEchoRowId(rowId)
    setEchoLoading(true)
    setEchoConnections([])
    setEchoError(null)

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

    try {
      const q = (titleVal || '').trim()
      if (!q) {
        setEchoConnections([])
        setEchoError(t('structuredViewBlock.echoNameRequired'))
        setEchoLoading(false)
        return
      }
      const res = await fetch(`/api/notes?search=${encodeURIComponent(q)}&limit=5`)
      const json = await res.json()

      let data = json.success && Array.isArray(json.data) ? json.data : []

      if (data.length === 0) {
        // Fallback to searching significant words if full title matches nothing
        const fallbackWord = getBestFallbackKeyword(q)
        if (fallbackWord) {
          const resFallback = await fetch(
            `/api/notes?search=${encodeURIComponent(fallbackWord)}&limit=5`,
          )
          const jsonFallback = await resFallback.json()
          if (jsonFallback.success && Array.isArray(jsonFallback.data)) {
            data = jsonFallback.data
          }
        }
      }

      if (data.length === 0) {
        setEchoError(t('structuredViewBlock.echoNoMatch', { query: q }))
      } else {
        setEchoConnections(
          data.map((n: any, idx: number) => ({
            noteId: n.id,
            title: n.title || t('structuredViewBlock.untitled'),
            similarity: Math.round((0.88 - idx * 0.04) * 100),
            updatedAt: n.updatedAt,
            isTextMatch: true,
          })),
        )
      }
    } catch (e) {
      console.error(e)
      setEchoError(t('structuredViewBlock.echoSearchError'))
    } finally {
      setEchoLoading(false)
    }
  }

  // Real-time analytics calculation for local/ notebook modes
  const analyticsData = useMemo(() => {
    if (isLocal) {
      if (localRows.length === 0) return null
      const total = localRows.length

      const checkboxStats: Array<{ colName: string; percentage: number; count: number }> = []
      localColumns.forEach((col) => {
        if (col.type === 'checkbox') {
          const checked = localRows.filter((r) => !!r.values[col.id]).length
          checkboxStats.push({
            colName: col.name,
            percentage: Math.round((checked / total) * 100),
            count: checked,
          })
        }
      })

      const selectStats: Array<{ colName: string; distribution: Record<string, number> }> = []
      localColumns.forEach((col) => {
        if (col.type === 'select') {
          const dist: Record<string, number> = {}
          localRows.forEach((r) => {
            const val = r.values[col.id] || ''
            if (val) {
              dist[val] = (dist[val] || 0) + 1
            }
          })
          selectStats.push({
            colName: col.name,
            distribution: dist,
          })
        }
      })

      return { total, checkboxStats, selectStats }
    } else {
      if (notes.length === 0 || !schemaHook.schema) return null
      const total = notes.length
      const props = schemaHook.schema.properties || []

      const checkboxStats: Array<{ colName: string; percentage: number; count: number }> = []
      const selectStats: Array<{ colName: string; distribution: Record<string, number> }> = []

      props.forEach((p) => {
        if (p.type === 'checkbox') {
          let checked = 0
          notes.forEach((n) => {
            const noteVals = schemaHook.noteValues[n.id] || {}
            if (noteVals[p.id] === true || noteVals[p.id] === 'true') {
              checked++
            }
          })
          checkboxStats.push({
            colName: p.name,
            percentage: Math.round((checked / total) * 100),
            count: checked,
          })
        } else if (p.type === 'select') {
          const dist: Record<string, number> = {}
          notes.forEach((n) => {
            const noteVals = schemaHook.noteValues[n.id] || {}
            const val = (noteVals[p.id] as string) || ''
            if (val) {
              dist[val] = (dist[val] || 0) + 1
            }
          })
          selectStats.push({
            colName: p.name,
            distribution: dist,
          })
        }
      })

      return { total, checkboxStats, selectStats }
    }
  }, [isLocal, localRows, localColumns, notes, schemaHook.schema, schemaHook.noteValues])

  const renderAnalyticsPanel = () => {
    if (!analyticsData || !showAnalytics) return null
    const { total, checkboxStats, selectStats } = analyticsData

    const hasCheckboxStats = checkboxStats.length > 0
    const hasSelectStats = selectStats.some((s) => Object.keys(s.distribution).length > 0)

    if (total === 0 || (!hasCheckboxStats && !hasSelectStats)) {
      return (
        <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-xs text-muted-foreground">
          <BarChart3 className="size-3.5 shrink-0 text-faint-foreground" />
          <span>{t('structuredViewBlock.analyticsNoData')}</span>
        </div>
      )
    }

    return (
      <div className="mb-2 space-y-3 rounded-xl border border-border bg-surface-subtle p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <BarChart3 className="size-3.5" />
            {t('structuredViewBlock.analyticsTitle')}
          </span>
          <span className="text-xs text-muted-foreground">
            {t('structuredViewBlock.analyticsTotalRows')}:{' '}
            <span className="font-mono tabular-nums text-foreground">{total}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {hasCheckboxStats && (
            <div className="space-y-2.5">
              <span className="block text-xs font-medium text-muted-foreground">
                {t('structuredViewBlock.analyticsCompletion')}
              </span>
              {checkboxStats.map((stat) => (
                <div key={stat.colName} className="space-y-1">
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="truncate text-foreground">{stat.colName}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {stat.percentage}% ({stat.count}/{total})
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
                      style={{ width: `${stat.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {hasSelectStats && (
            <div className="space-y-2.5">
              <span className="block text-xs font-medium text-muted-foreground">
                {t('structuredViewBlock.analyticsDistribution')}
              </span>
              <div className="custom-scrollbar max-h-[140px] space-y-2.5 overflow-y-auto pe-1">
                {selectStats.map((stat) => {
                  const distKeys = Object.keys(stat.distribution)
                  if (distKeys.length === 0) return null
                  return (
                    <div key={stat.colName} className="space-y-1">
                      <div className="text-xs text-foreground">{stat.colName}</div>
                      <div className="flex flex-wrap gap-1">
                        {distKeys.map((val) => {
                          const count = stat.distribution[val]
                          const pct = Math.round((count / total) * 100)
                          return (
                            <span
                              key={val}
                              style={getOptionColor(val).style}
                              className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs"
                            >
                              <span className="max-w-[80px] truncate">{val}</span>
                              <span className="tabular-nums opacity-80">
                                {count} · {pct}%
                              </span>
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  const isRTL = textDirection(language) === 'rtl'

  /** Block actions: hidden at rest, revealed on hover / keyboard focus, always visible on touch screens. */
  const revealClass =
    'opacity-0 group-hover/svb:opacity-100 group-focus-within/svb:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity duration-150 motion-reduce:transition-none'
  const toolbarBtnClass =
    'h-7 min-h-7 gap-1 px-2 text-xs font-normal text-muted-foreground hover:text-foreground'

  // ====================================================
  // LOCAL DATABASE RENDERING (Mode A)
  // ====================================================
  if (isLocal) {
    return (
      <div className="structured-view-embed-container group/svb relative my-6" dir="auto">
        {/* Block toolbar — a thin line above the table */}
        <div className="flex h-8 items-center gap-1 text-xs">
          <span className="me-auto truncate text-xs font-medium text-muted-foreground">
            {t('structuredViewBlock.localDbTitle')}
          </span>

          <div className={cn('flex items-center gap-0.5', revealClass)}>
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={showAnalytics}
              onClick={() => setShowAnalytics(!showAnalytics)}
              className={cn(toolbarBtnClass, showAnalytics && 'bg-accent text-foreground')}
            >
              <BarChart3 className="size-3.5" />
              <span>{t('structuredViewBlock.analyticsShort')}</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowConvertModal(true)}
              className={toolbarBtnClass}
            >
              <FolderPlus className="size-3.5" />
              <span>{t('structuredViewBlock.convertToNotebook')}</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => updateAttributes({ isLocal: false })}
              className={toolbarBtnClass}
            >
              <Link2 className="size-3.5" />
              <span>{t('structuredViewBlock.linkToNotebook')}</span>
            </Button>
          </div>
        </div>

        {renderAnalyticsPanel()}

        {/* Conversion to a structured notebook */}
        <Dialog
          open={showConvertModal}
          onOpenChange={(open) => {
            if (!converting) setShowConvertModal(open)
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-medium">
                <FolderPlus className="size-4 text-muted-foreground" />
                {t('structuredViewBlock.convertModalTitle')}
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-relaxed">
                {t('structuredViewBlock.convertModalDesc')}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <label
                htmlFor="svb-convert-name"
                className="text-xs font-medium text-muted-foreground"
              >
                {t('structuredViewBlock.convertNotebookNameLabel')}
              </label>
              <input
                id="svb-convert-name"
                type="text"
                placeholder={t('structuredViewBlock.convertNotebookNamePlaceholder')}
                value={newNotebookName}
                onChange={(e) => setNewNotebookName(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation()
                  if (e.key === 'Enter' && newNotebookName && !converting)
                    void handleConvertToNotebook()
                }}
                className="h-8 w-full rounded-md border border-border bg-background px-2.5 text-[13px] outline-none placeholder:text-faint-foreground focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <DialogFooter>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowConvertModal(false)}
                disabled={converting}
              >
                {t('structuredViewBlock.cancel')}
              </Button>
              <Button
                size="sm"
                onClick={handleConvertToNotebook}
                disabled={converting || !newNotebookName}
              >
                {converting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    {t('structuredViewBlock.converting')}
                  </>
                ) : (
                  t('structuredViewBlock.createNotebook')
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Interactive local table */}
        <div className="overflow-x-auto">
          <table
            className="w-full border-collapse text-start text-[13px]"
            style={{
              minWidth: localColumns.length > 4 ? `${localColumns.length * 140 + 80}px` : undefined,
            }}
          >
            <thead>
              <tr>
                <th className="w-14 border border-border px-1 py-1.5" aria-hidden />
                {localColumns.map((col) => (
                  <th
                    key={col.id}
                    className={cn(
                      'group/header border border-border px-2 py-1.5 text-start align-middle font-medium',
                      col.id === 'col-title' && 'w-[40%] min-w-[10rem]',
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        value={col.name}
                        onChange={(e) => updateLocalColumnName(col.id, e.target.value)}
                        onKeyDown={(e) => e.stopPropagation()}
                        aria-label={t('structuredViewBlock.propertyName', {
                          index: localColumns.indexOf(col) + 1,
                        })}
                        size={1}
                        className="w-full min-w-[3rem] rounded-sm border-0 bg-transparent px-1 text-xs font-medium text-muted-foreground outline-none transition-colors focus:bg-accent/50 focus:text-foreground"
                      />

                      {col.id !== 'col-title' && (
                        <select
                          value={col.type}
                          onChange={(e) => updateLocalColumnType(col.id, e.target.value as any)}
                          className="shrink-0 cursor-pointer rounded-sm border-0 bg-transparent px-0.5 text-xs font-normal text-muted-foreground opacity-0 outline-none transition-opacity hover:text-foreground focus:bg-accent/50 focus:opacity-100 group-hover/header:opacity-100 [@media(hover:none)]:opacity-100"
                        >
                          <option value="text">{t('structuredViewBlock.colTypeText')}</option>
                          <option value="checkbox">
                            {t('structuredViewBlock.colTypeCheckbox')}
                          </option>
                          <option value="select">{t('structuredViewBlock.colTypeSelect')}</option>
                        </select>
                      )}

                      {col.type === 'select' && (
                        <input
                          placeholder={t('structuredViewBlock.selectOptionsPlaceholder')}
                          value={col.options?.join(', ') || ''}
                          onChange={(e) => updateLocalColumnOptions(col.id, e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          size={1}
                          className="w-24 shrink-0 rounded-sm border-0 bg-transparent px-1 text-xs font-normal text-muted-foreground opacity-0 outline-none transition-opacity placeholder:text-faint-foreground focus:bg-accent/50 focus:opacity-100 group-hover/header:opacity-100 [@media(hover:none)]:opacity-100"
                        />
                      )}

                      {col.id !== 'col-title' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteLocalColumn(col.id)
                          }}
                          className="ms-auto shrink-0 rounded-sm p-0.5 text-faint-foreground opacity-0 transition-opacity hover:text-destructive focus-visible:opacity-100 group-hover/header:opacity-100 [@media(hover:none)]:opacity-100"
                          title={t('structuredViewBlock.deleteColumn')}
                          aria-label={t('structuredViewBlock.deleteColumn')}
                        >
                          <Trash2 className="size-3" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
                <th className="w-9 border border-border px-1 py-1.5 text-center">
                  <button
                    type="button"
                    onClick={addLocalColumn}
                    className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    title={t('structuredViewBlock.addColumn')}
                    aria-label={t('structuredViewBlock.addColumn')}
                  >
                    <Plus className="size-3.5" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {localRows.map((row) => (
                <Fragment key={row.id}>
                  <tr key={row.id} className="group/row transition-colors hover:bg-accent/40">
                    <td className="border border-border px-1 py-1 text-center align-middle">
                      <div className="flex items-center justify-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => deleteLocalRow(row.id)}
                          className="rounded-sm p-1 text-faint-foreground opacity-0 transition-opacity hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100"
                          title={t('structuredViewBlock.deleteRow')}
                          aria-label={t('structuredViewBlock.deleteRow')}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleLocalEcho(row.id, row.values['col-title'])}
                          aria-pressed={activeEchoRowId === row.id}
                          className={cn(
                            'rounded-sm p-1 transition-opacity',
                            activeEchoRowId === row.id
                              ? 'bg-ai-soft text-ai opacity-100'
                              : 'text-faint-foreground opacity-0 hover:text-ai focus-visible:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100',
                          )}
                          title={t('structuredViewBlock.semanticEcho')}
                          aria-label={t('structuredViewBlock.semanticEcho')}
                        >
                          <Sparkles className="size-3.5" />
                        </button>
                      </div>
                    </td>

                    {localColumns.map((col) => {
                      const cellVal = row.values[col.id]
                      const badgeStyle =
                        col.type === 'select' && cellVal ? getOptionColor(cellVal).style : undefined

                      return (
                        <td key={col.id} className="border border-border px-2 py-1 align-middle">
                          {col.type === 'checkbox' ? (
                            <input
                              type="checkbox"
                              checked={!!cellVal}
                              onChange={(e) =>
                                updateLocalCellValue(row.id, col.id, e.target.checked)
                              }
                              onKeyDown={(e) => e.stopPropagation()}
                              className="size-3.5 cursor-pointer rounded-sm accent-[var(--primary)]"
                            />
                          ) : col.type === 'select' ? (
                            <select
                              value={cellVal || ''}
                              onChange={(e) => updateLocalCellValue(row.id, col.id, e.target.value)}
                              onKeyDown={(e) => e.stopPropagation()}
                              style={badgeStyle}
                              className={cn(
                                'max-w-full cursor-pointer rounded-md border-0 bg-transparent px-1.5 py-0.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                !cellVal && 'text-faint-foreground',
                              )}
                            >
                              <option value="" className="bg-popover text-foreground">
                                —
                              </option>
                              {col.options?.map((opt) => (
                                <option
                                  key={opt}
                                  value={opt}
                                  className="bg-popover text-foreground"
                                >
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              size={1}
                              value={cellVal || ''}
                              placeholder={
                                col.id === 'col-title'
                                  ? t('structuredViewBlock.namePlaceholder')
                                  : ''
                              }
                              onChange={(e) => updateLocalCellValue(row.id, col.id, e.target.value)}
                              onKeyDown={(e) => {
                                e.stopPropagation()
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  addLocalRow()
                                }
                              }}
                              className="w-full rounded-sm border-0 bg-transparent px-1 py-0.5 text-[13px] text-foreground outline-none placeholder:text-faint-foreground focus:bg-accent/50"
                            />
                          )}
                        </td>
                      )
                    })}
                    <td className="border border-border" />
                  </tr>

                  {/* Nearby notes for this row */}
                  {activeEchoRowId === row.id && (
                    <tr>
                      <td
                        colSpan={localColumns.length + 2}
                        className="border border-border bg-surface-subtle px-3 py-2.5"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-1.5 font-medium text-ai">
                              <Brain className="size-3.5" />
                              {t('structuredViewBlock.echoPopoverTitle')}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveEchoRowId(null)
                                setEchoConnections([])
                              }}
                              className="rounded-sm text-xs text-muted-foreground transition-colors hover:text-foreground"
                            >
                              {t('structuredViewBlock.close')}
                            </button>
                          </div>

                          {echoLoading ? (
                            <div className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
                              <Loader2 className="size-3.5 animate-spin text-ai" />
                              <span>{t('structuredViewBlock.echoLoading')}</span>
                            </div>
                          ) : echoError || echoConnections.length === 0 ? (
                            <div className="space-y-1 py-0.5">
                              <p className="text-xs text-muted-foreground">
                                {echoError || t('structuredViewBlock.noEchoFound')}
                              </p>
                              <p className="max-w-lg text-xs text-muted-foreground">
                                {t('structuredViewBlock.echoUpgradeText')}
                              </p>
                            </div>
                          ) : (
                            <ul className="grid max-w-2xl grid-cols-1 gap-x-4 sm:grid-cols-2">
                              {echoConnections.map((conn) => (
                                <li
                                  key={conn.noteId}
                                  className="group/echo flex items-center justify-between gap-2 rounded-md px-1.5 py-1 text-xs transition-colors hover:bg-accent"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openNotePeek({ noteId: conn.noteId })}
                                    className="flex-1 truncate text-start text-foreground"
                                  >
                                    {conn.title}
                                  </button>
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        window.dispatchEvent(
                                          new CustomEvent('memento-insert-citation', {
                                            detail: {
                                              noteId: conn.noteId,
                                              noteTitle:
                                                conn.title || t('structuredViewBlock.untitled'),
                                              excerpt: '',
                                              atEnd: false,
                                            },
                                          }),
                                        )
                                        toast.success(t('structuredViewBlock.citationInserted'))
                                      }}
                                      className="rounded-sm p-1 text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/echo:opacity-100 [@media(hover:none)]:opacity-100"
                                      title={t('structuredViewBlock.insertCitation')}
                                      aria-label={t('structuredViewBlock.insertCitation')}
                                    >
                                      <Link2 className="size-3.5" />
                                    </button>
                                    <span className="rounded-md bg-ai-soft px-1.5 py-0.5 text-xs text-ai">
                                      {conn.isTextMatch
                                        ? t('structuredViewBlock.keywordMatch')
                                        : `${conn.similarity}%`}
                                    </span>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        {localRows.length === 0 && (
          <p className="py-4 text-center text-xs text-muted-foreground">
            {t('structuredViewBlock.emptyTable')}
          </p>
        )}

        <button
          type="button"
          onClick={addLocalRow}
          className="mt-1 flex h-7 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <Plus className="size-3.5" />
          <span>{t('structuredViewBlock.addRow')}</span>
        </button>
      </div>
    )
  }

  // ====================================================
  // NOTEBOOK LINKED VIEW RENDERING (Mode B)
  // ====================================================

  // No notebook associated: show the notebook selector
  if (!effectiveNotebookId) {
    return (
      <div
        className="my-6 flex flex-col items-start gap-2 rounded-lg border border-border bg-surface-subtle p-4 text-[13px]"
        dir={isRTL ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center gap-1.5 font-medium text-foreground">
          <Table className="size-4 text-muted-foreground" />
          <span>{t('structuredViewBlock.selectNotebook')}</span>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t('structuredViewBlock.noNotebookDesc')}
        </p>

        <div className="flex w-full max-w-md flex-wrap items-center gap-2 pt-1">
          <select
            onChange={(e) => {
              if (e.target.value) {
                updateAttributes({ notebookId: e.target.value })
              }
            }}
            className="h-8 w-full max-w-xs rounded-md border border-border bg-background px-2 text-[13px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            defaultValue=""
          >
            <option value="" disabled>
              {t('structuredViewBlock.chooseNotebook')}
            </option>
            {notebooks.map((nb) => (
              <option key={nb.id} value={nb.id}>
                {nb.icon ? `${nb.icon} ` : ''}
                {nb.name}
              </option>
            ))}
          </select>

          <span className="text-xs text-muted-foreground">{t('structuredViewBlock.or')}</span>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => updateAttributes({ isLocal: true })}
            className="text-xs"
          >
            {t('structuredViewBlock.createLocalDb')}
          </Button>
        </div>
      </div>
    )
  }

  // Loading state
  const isLoading = schemaHook.loading || notesLoading
  if (isLoading) {
    return (
      <div className="my-6 flex h-24 items-center justify-center" aria-busy="true">
        <Loader2 className="size-4 animate-spin text-faint-foreground" />
      </div>
    )
  }

  // Error state
  const hasError = schemaHook.error || notesError
  if (hasError) {
    return (
      <div
        className="my-6 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-subtle px-3 py-2.5 text-[13px]"
        dir={isRTL ? 'rtl' : 'ltr'}
      >
        <AlertCircle className="size-4 shrink-0 text-destructive" />
        <span className="flex-1 text-foreground">{schemaHook.error || notesError}</span>
        <Button size="sm" variant="outline" onClick={handleRetry}>
          {t('structuredViewBlock.retry')}
        </Button>
      </div>
    )
  }

  // Notebook has no schema configured
  if (!schemaHook.schema) {
    return (
      <div
        className="my-6 flex flex-col items-start gap-2 rounded-lg border border-border bg-surface-subtle p-4 text-[13px]"
        dir={isRTL ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center gap-1.5 font-medium text-foreground">
          <Table className="size-4 text-muted-foreground" />
          <span>{currentNotebook?.name || t('structuredViewBlock.insertLabel')}</span>
          <button
            type="button"
            onClick={() => updateAttributes({ notebookId: null })}
            className="ms-1 rounded-sm text-xs font-normal text-muted-foreground transition-colors hover:text-foreground"
          >
            {t('structuredViewBlock.change')}
          </button>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t('structuredViewBlock.noSchema')}
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => router.push(`/home?notebook=${effectiveNotebookId}`)}
          className="text-xs"
        >
          <span>{t('structuredViewBlock.openInNotebook')}</span>
          <ExternalLink className="size-3.5 rtl:-scale-x-100" />
        </Button>
      </div>
    )
  }

  // Normal view rendering
  return (
    <div className="structured-view-embed-container group/svb relative my-6" dir="auto">
      {/* Block toolbar — a thin line above the view */}
      <div className="flex h-8 items-center gap-1 text-xs">
        <div className="me-auto flex min-w-0 items-center gap-1.5">
          {currentNotebook?.icon ? (
            <span className="text-sm leading-none">{currentNotebook.icon}</span>
          ) : (
            <Table className="size-3.5 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate text-xs font-medium text-muted-foreground">
            {currentNotebook?.name}
          </span>
          <button
            type="button"
            onClick={() => updateAttributes({ notebookId: null })}
            className={cn(
              'shrink-0 rounded-sm px-1 text-xs text-muted-foreground hover:text-foreground',
              revealClass,
            )}
            title={t('structuredViewBlock.changeNotebook')}
          >
            {t('structuredViewBlock.change')}
          </button>
        </div>

        <div className={cn('flex items-center gap-0.5', revealClass)}>
          {/* Table / gallery segmented control */}
          <div role="radiogroup" className="me-1 flex items-center rounded-lg bg-muted p-0.5">
            {[
              {
                id: 'table' as const,
                icon: Table,
                label: t('structuredViewBlock.displayModeTable'),
              },
              {
                id: 'gallery' as const,
                icon: LayoutGrid,
                label: t('structuredViewBlock.displayModeGallery'),
              },
            ].map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={displayMode === id}
                onClick={() => setMode(id)}
                className={cn(
                  'flex h-6 items-center rounded-md px-1.5 transition-colors',
                  displayMode === id
                    ? 'bg-background text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                title={label}
                aria-label={label}
              >
                <Icon className="size-3.5" />
              </button>
            ))}
          </div>

          <Button
            size="sm"
            variant="ghost"
            aria-pressed={showAnalytics}
            onClick={() => setShowAnalytics(!showAnalytics)}
            className={cn(toolbarBtnClass, showAnalytics && 'bg-accent text-foreground')}
          >
            <BarChart3 className="size-3.5" />
            <span>{t('structuredViewBlock.analyticsShort')}</span>
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => router.push(`/home?notebook=${effectiveNotebookId}`)}
            className={toolbarBtnClass}
          >
            <span>{t('structuredViewBlock.openInNotebook')}</span>
            <ExternalLink className="size-3 rtl:-scale-x-100" />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => updateAttributes({ isLocal: true, notebookId: null })}
            className={toolbarBtnClass}
          >
            {t('structuredViewBlock.switchToLocalDb')}
          </Button>
        </div>
      </div>

      {renderAnalyticsPanel()}

      {/* Structured views content */}
      <div className="custom-scrollbar max-h-[400px] min-h-[80px] overflow-auto">
        <StructuredViewsContainer
          mode={displayMode}
          notes={notes}
          schema={schemaHook.schema}
          noteValues={schemaHook.noteValues}
          notebookColor={currentNotebook?.color}
          onOpen={handleOpenNote}
          onNoteValuesPatch={schemaHook.patchNoteValuesLocal}
          onCreateNote={() => {}}
          onSetKanbanGroupProperty={() => {}}
          onDeleteProperty={async (propertyId) => {
            await schemaHook.deleteProperty(propertyId)
          }}
        />
      </div>
    </div>
  )
}
