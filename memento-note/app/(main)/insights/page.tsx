'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import dynamic from 'next/dynamic'
import { useRouter, useSearchParams } from 'next/navigation'
import { useLanguage } from '@/lib/i18n'
import { motion, AnimatePresence, useReducedMotion } from 'motion/react'
import {
  Sparkles,
  RefreshCw,
  Plus,
  Clock,
  AlertCircle,
  ChevronRight,
  ChevronDown,
  Database,
  Network,
  Search,
  ArrowUpDown,
  ArrowRight,
  Link2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useNotePeek, NotePeekPanel } from '@/components/note-peek'
import { createNote } from '@/app/actions/notes'
import { emitNoteChange } from '@/lib/note-change-sync'
import { Button } from '@/components/ui/button'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { ViewEmpty, segmentedTrackClass, segmentClass } from '@/components/view-header'
import { GeneratedCover, NotebookTile } from '@/components/generated-cover'
import { getNotebookHue, INBOX_HUE } from '@/lib/theme/notebook-colors'
import { themeHue, type NetworkGraphLabels } from '@/components/network-graph'
import { localeForLanguage } from '@/components/dashboard-today-format'
import { cn } from '@/lib/utils'
import { getInsightsNoteMeta, type InsightsNoteMeta } from './actions'

const NetworkGraph = dynamic(
  () => import('@/components/network-graph').then((m) => ({ default: m.NetworkGraph })),
  {
    loading: () => (
      <div className="flex h-full w-full items-center justify-center">
        <RefreshCw
          className="animate-spin text-faint-foreground motion-reduce:animate-none"
          size={20}
        />
      </div>
    ),
    ssr: false,
  },
)

interface Note {
  id: string
  title: string | null
  content: string
  clusterId?: number
  isCentral?: boolean
}

interface Cluster {
  id: string
  clusterId: number
  name?: string
  noteIds: string[]
}

interface BridgeNote {
  noteId: string
  bridgeScore: number
  clustersConnected: number[]
  clusterNames?: string[]
  note?: {
    id: string
    title: string | null
    content: string
  }
}

interface BridgeSuggestion {
  clusterAId: number
  clusterBId: number
  clusterAName: string
  clusterBName: string
  suggestedTitle: string
  suggestedContent: string
  justification: string
}

const DASHBOARD_PREVIEW = 8
const SUGGESTIONS_PREVIEW = 3
const THEME_NOTES_PREVIEW = 3

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export default function InsightsPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t, language } = useLanguage()
  const { requestAiConsent } = useAiConsent()
  const analysisNotice = t('insightsView.emptyDescription')
  const locale = localeForLanguage(language)

  const [notes, setNotes] = useState<Note[]>([])
  const [clusters, setClusters] = useState<Cluster[]>([])
  const [bridgeNotes, setBridgeNotes] = useState<BridgeNote[]>([])
  const [suggestions, setSuggestions] = useState<BridgeSuggestion[]>([])
  const [noteMeta, setNoteMeta] = useState<Record<string, InsightsNoteMeta>>({})
  const [loading, setLoading] = useState(true)
  const [isCalculating, setIsCalculating] = useState(false)
  const [isReindexing, setIsReindexing] = useState(false)
  const [embeddingStats, setEmbeddingStats] = useState<{ indexed: number; total: number } | null>(
    null,
  )
  const [isStale, setIsStale] = useState(false)
  const [lastCalculated, setLastCalculated] = useState<Date | null>(null)
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null)
  const [mapMode, setMapMode] = useState<'map' | 'list'>('map')
  const [listFilter, setListFilter] = useState('')
  const [listSort, setListSort] = useState<'size' | 'alpha' | 'bridges'>('size')
  /** Only one theme is expanded in the list (null = all collapsed). */
  const [expandedListClusterId, setExpandedListClusterId] = useState<string | null>(null)
  const [dashboardFilter, setDashboardFilter] = useState('')
  const [bridgesShowAll, setBridgesShowAll] = useState(false)
  const [isolatedShowAll, setIsolatedShowAll] = useState(false)
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [suggestionsShowAll, setSuggestionsShowAll] = useState(false)
  const [themeNotesShowAll, setThemeNotesShowAll] = useState(false)
  const [actingSuggestionKey, setActingSuggestionKey] = useState<string | null>(null)
  const [recalcOpen, setRecalcOpen] = useState(false)
  const autoSelected = useRef(false)
  const peek = useNotePeek()
  const prefersReducedMotion = useReducedMotion()

  // ─── Formats ─────────────────────────────────────────────────────────────────

  const fmtNumber = useCallback((n: number) => n.toLocaleString(locale), [locale])
  const fmtPercent = useCallback(
    (score: number) =>
      new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(score),
    [locale],
  )
  const fmtList = useCallback(
    (items: string[]) => {
      try {
        return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(items)
      } catch {
        return items.join(', ')
      }
    },
    [locale],
  )
  /** Plural-aware label: `key_one`, `key_few`… with `key_other` as fallback. */
  const tp = useCallback(
    (key: string, count: number, params: Record<string, string | number> = {}) => {
      const rule = new Intl.PluralRules(locale).select(count)
      const full = `appViews.insights.${key}_${rule}`
      const value = t(full, { ...params, count: fmtNumber(count) })
      return value === full
        ? t(`appViews.insights.${key}_other`, { ...params, count: fmtNumber(count) })
        : value
    },
    [t, locale, fmtNumber],
  )
  const formatAgo = useCallback(
    (date: Date) => {
      const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
      const sec = Math.round((date.getTime() - Date.now()) / 1000)
      const abs = Math.abs(sec)
      if (abs < 60) return rtf.format(0, 'second')
      if (abs < 3600) return rtf.format(Math.round(sec / 60), 'minute')
      if (abs < 86400) return rtf.format(Math.round(sec / 3600), 'hour')
      return rtf.format(Math.round(sec / 86400), 'day')
    },
    [locale],
  )

  const themeName = useCallback(
    (c: Pick<Cluster, 'name' | 'clusterId'> | undefined, fallbackId?: number) =>
      c?.name?.trim() ||
      t('insightsView.clusterFallback', { index: c?.clusterId ?? fallbackId ?? 0 }),
    [t],
  )
  const clusterById = useCallback(
    (id: string | number) => clusters.find((c) => c.id === String(id)),
    [clusters],
  )

  // ─── Initial load ──────────────────────────────────────────────────────

  useEffect(() => {
    loadInitialData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const clusterParam = searchParams.get('cluster')
    if (!clusterParam || clusters.length === 0) return
    const match = clusters.find(
      (c) => c.id === clusterParam || String(c.clusterId) === clusterParam,
    )
    if (match) setSelectedClusterId(match.id)
  }, [searchParams, clusters])

  // Open on the theme of the strongest bridge note (or the largest theme) so the panel tells something.
  useEffect(() => {
    if (autoSelected.current || clusters.length === 0) return
    autoSelected.current = true
    if (searchParams.get('cluster')) return
    const top = [...bridgeNotes]
      .sort((a, b) => b.bridgeScore - a.bridgeScore)
      .find((b) => b.clustersConnected?.some((cid) => clusters.some((c) => c.id === String(cid))))
    const fromBridge = top?.clustersConnected
      .map(String)
      .find((id) => clusters.some((c) => c.id === id))
    const largest = [...clusters].sort((a, b) => b.noteIds.length - a.noteIds.length)[0]
    setSelectedClusterId(fromBridge ?? largest?.id ?? null)
  }, [clusters, bridgeNotes, searchParams])

  // Notebook of each clustered note (thumbnail hue, notebook counts).
  useEffect(() => {
    const ids = notes
      .filter((n) => n.clusterId !== undefined && n.clusterId !== null)
      .map((n) => n.id)
    if (ids.length === 0) return
    let cancelled = false
    getInsightsNoteMeta(ids)
      .then((meta) => {
        if (!cancelled) setNoteMeta(meta)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [notes])

  useEffect(() => {
    setThemeNotesShowAll(false)
    setSuggestionsOpen(false)
    setSuggestionsShowAll(false)
  }, [selectedClusterId])

  const applyClusters = (data: { clusters?: Cluster[]; notes?: Note[] }) => {
    const list = (data.clusters || []).map((c) => ({ ...c, id: c.clusterId.toString() }))
    setNotes(data.notes || [])
    setClusters(list)
  }

  const loadSuggestions = async () => {
    const suggestionsRes = await fetch('/api/bridge-notes/suggestions')
    if (suggestionsRes.ok) {
      const suggestionsData = await suggestionsRes.json()
      setSuggestions(suggestionsData.suggestions || [])
    }
  }

  const loadInitialData = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/clusters')
      if (res.ok) {
        const data = await res.json()
        if (typeof data.embeddingCount === 'number' && typeof data.totalNotes === 'number') {
          setEmbeddingStats({ indexed: data.embeddingCount, total: data.totalNotes })
        }
        if (data.clusters?.length > 0) {
          applyClusters(data)
          setIsStale(!!data.stale)
          setLastCalculated(data.lastCalculated ? new Date(data.lastCalculated) : null)

          // Bridge notes come enriched in the GET /clusters response
          if (data.bridgeNotes?.length > 0) {
            setBridgeNotes(data.bridgeNotes)
          } else {
            const bridgeRes = await fetch('/api/bridge-notes?details=true')
            if (bridgeRes.ok) {
              const bridgeData = await bridgeRes.json()
              setBridgeNotes(bridgeData.bridgeNotes || [])
            }
          }
          await loadSuggestions()
        } else {
          setIsStale(false)
        }
      }
    } catch (error) {
      console.error('Error loading data:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleReindexEmbeddings = async () => {
    setIsReindexing(true)
    try {
      const res = await fetch('/api/notes/reindex', { method: 'POST' })
      if (!res.ok) throw new Error('reindex failed')
      const data = await res.json()
      setEmbeddingStats((prev) => ({
        indexed: data.count ?? prev?.indexed ?? 0,
        total: data.total ?? prev?.total ?? notes.length,
      }))
      setIsStale(true)
    } catch (error) {
      console.error('Error reindexing embeddings:', error)
    } finally {
      setIsReindexing(false)
    }
  }

  // ─── Analysis (POST) ──────────────────────────────────────────────────────────

  const performAnalysis = async () => {
    // The analysis sends the text of the notes to the AI provider: ask for the
    // user's agreement first (the server refuses without it), and say so when it fails.
    if (!(await requestAiConsent())) return
    setIsCalculating(true)
    try {
      const res = await fetch('/api/clusters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })

      if (res.ok) {
        const data = await res.json()
        const clusterCount = data.clusters?.length || 0
        if (clusterCount === 0) {
          toast.info(t('insightsView.analysisNoClusters'))
        } else {
          toast.success(t('insightsView.analysisSuccess', { count: clusterCount }))
        }
        applyClusters(data)
        setBridgeNotes(data.bridgeNotes || [])
        setIsStale(false)
        setLastCalculated(new Date())
        await loadSuggestions()
        if (data.notes?.length) {
          setEmbeddingStats((prev) => ({
            indexed: prev?.indexed ?? data.notes.length,
            total: data.notes.length,
          }))
        }
      } else {
        toast.error(t('insightsView.analysisFailed'))
      }
    } catch (error) {
      console.error('Error running analysis:', error)
      toast.error(t('insightsView.analysisFailed'))
    } finally {
      setIsCalculating(false)
    }
  }

  const handleNoteClick = useCallback(
    (noteId: string) => {
      peek.open(noteId)
    },
    [peek.open],
  )

  const handleCreateSuggestion = useCallback(
    async (s: BridgeSuggestion) => {
      const key = `${s.clusterAId}-${s.clusterBId}`
      setActingSuggestionKey(key)
      try {
        const html = `<p>${s.suggestedContent.replace(/</g, '&lt;')}</p><p><em>${s.justification.replace(/</g, '&lt;')}</em></p>`
        const note = await createNote({ title: s.suggestedTitle, content: html })
        if (!note) throw new Error('create failed')
        emitNoteChange({ type: 'created', note })
        await fetch('/api/bridge-notes', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clusterAId: s.clusterAId, clusterBId: s.clusterBId }),
        })
        setSuggestions((prev) =>
          prev.filter((x) => !(x.clusterAId === s.clusterAId && x.clusterBId === s.clusterBId)),
        )
        toast.success(t('insightsView.suggestions.created'))
        router.push(`/home?openNote=${note.id}`)
      } catch {
        toast.error(t('insightsView.suggestions.createError'))
      } finally {
        setActingSuggestionKey(null)
      }
    },
    [router, t],
  )

  const handleDismissSuggestion = useCallback(
    async (s: BridgeSuggestion) => {
      const key = `${s.clusterAId}-${s.clusterBId}`
      setActingSuggestionKey(key)
      try {
        const res = await fetch('/api/bridge-notes', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clusterAId: s.clusterAId, clusterBId: s.clusterBId }),
        })
        if (!res.ok) throw new Error()
        setSuggestions((prev) =>
          prev.filter((x) => !(x.clusterAId === s.clusterAId && x.clusterBId === s.clusterBId)),
        )
      } catch {
        toast.error(t('insightsView.suggestions.dismissError'))
      } finally {
        setActingSuggestionKey(null)
      }
    },
    [t],
  )

  // ─── Derived data ───────────────────────────────────────────────────────

  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes])

  const selectedCluster = useMemo(
    () => clusters.find((c) => c.id === selectedClusterId) ?? null,
    [clusters, selectedClusterId],
  )

  const rankedBridges = useMemo(
    () => [...bridgeNotes].sort((a, b) => b.bridgeScore - a.bridgeScore),
    [bridgeNotes],
  )

  const bridgeTitle = useCallback(
    (b: BridgeNote) =>
      b.note?.title?.trim() ||
      noteById.get(b.noteId)?.title?.trim() ||
      t('insightsView.unknownNote'),
    [noteById, t],
  )

  /** Intro sentence, composed from the data (no AI). */
  const intro = useMemo(() => {
    if (clusters.length === 0) return ''
    const first = tp('themesIntro', clusters.length)
    const top = rankedBridges.find(
      (b) => (b.clustersConnected ?? []).filter((cid) => clusterById(cid)).length >= 2,
    )
    if (top) {
      const [a, b] = top.clustersConnected.filter((cid) => clusterById(cid))
      return `${first} ${t('appViews.insights.introBridge', {
        title: bridgeTitle(top),
        a: themeName(clusterById(a), a),
        b: themeName(clusterById(b), b),
      })}`
    }
    return clusters.length > 1 ? `${first} ${t('appViews.insights.introNoBridge')}` : first
  }, [clusters, rankedBridges, clusterById, bridgeTitle, themeName, tp, t])

  const notebookLabel = useCallback(
    (noteId: string) => noteMeta[noteId]?.notebookName ?? t('sidebar.inbox'),
    [noteMeta, t],
  )
  const noteHue = useCallback(
    (noteId: string) => {
      const m = noteMeta[noteId]
      return m?.notebookId
        ? getNotebookHue({ id: m.notebookId, color: m.notebookColor })
        : INBOX_HUE
    },
    [noteMeta],
  )

  /** Everything the selected-theme panel shows. */
  const themeDetail = useMemo(() => {
    if (!selectedCluster) return null
    const members = selectedCluster.noteIds
      .map((id) => noteById.get(id))
      .filter((n): n is Note => !!n)
      .sort((a, b) => Number(!!b.isCentral) - Number(!!a.isCentral))
    const byNotebook = new Map<string, { name: string; count: number }>()
    for (const n of members) {
      const m = noteMeta[n.id]
      if (!m?.notebookId || !m.notebookName) continue
      const entry = byNotebook.get(m.notebookId) ?? { name: m.notebookName, count: 0 }
      entry.count++
      byNotebook.set(m.notebookId, entry)
    }
    const topNotebook = [...byNotebook.values()].sort((a, b) => b.count - a.count)[0] ?? null
    const bridges = rankedBridges.filter((b) =>
      b.clustersConnected?.map(String).includes(selectedCluster.id),
    )
    const linked = new Map<string, string>()
    for (const b of bridges) {
      for (const cid of b.clustersConnected) {
        if (String(cid) === selectedCluster.id) continue
        linked.set(String(cid), themeName(clusterById(cid), cid))
      }
    }
    const themeSuggestions = suggestions.filter(
      (s) =>
        String(s.clusterAId) === selectedCluster.id || String(s.clusterBId) === selectedCluster.id,
    )
    const suggestionTargets = [
      ...new Set(
        themeSuggestions.map((s) =>
          String(s.clusterAId) === selectedCluster.id ? s.clusterBName : s.clusterAName,
        ),
      ),
    ]
    return {
      members,
      notebookCount: byNotebook.size,
      topNotebook,
      bridges,
      linkedNames: [...linked.values()],
      themeSuggestions,
      suggestionTargets,
    }
  }, [selectedCluster, noteById, noteMeta, rankedBridges, suggestions, clusterById, themeName])

  const themeDescription = useMemo(() => {
    if (!themeDetail) return ''
    const parts: string[] = []
    if (themeDetail.topNotebook) {
      parts.push(
        themeDetail.notebookCount === 1
          ? t('appViews.insights.themeOneNotebook', { notebook: themeDetail.topNotebook.name })
          : t('appViews.insights.themeManyNotebooks', { notebook: themeDetail.topNotebook.name }),
      )
    }
    parts.push(
      themeDetail.bridges.length > 0 && themeDetail.linkedNames.length > 0
        ? tp('themeLinked', themeDetail.bridges.length, {
            themes: fmtList(themeDetail.linkedNames),
          })
        : t('appViews.insights.themeIsolated'),
    )
    return parts.join(' ')
  }, [themeDetail, t, tp, fmtList])

  const isolatedClusters = useMemo(() => {
    const networkedIds = new Set(
      bridgeNotes.flatMap((b) => b.clustersConnected.map((cid) => String(cid))),
    )
    return clusters.filter((c) => !networkedIds.has(c.id))
  }, [clusters, bridgeNotes])

  const listClusters = useMemo(() => {
    const q = listFilter.trim().toLowerCase()
    const rows = clusters.map((cluster) => {
      const clusterNotes = cluster.noteIds
        .map((id) => noteById.get(id))
        .filter((n): n is Note => !!n)
      const clusterBridges = bridgeNotes.filter((b) =>
        b.clustersConnected?.some((cid) => String(cid) === cluster.id || cid === cluster.clusterId),
      )
      const name = themeName(cluster)
      const matchingNotes = q
        ? clusterNotes.filter((n) => (n.title || '').toLowerCase().includes(q))
        : clusterNotes
      const nameMatches = !q || name.toLowerCase().includes(q)
      return { cluster, name, clusterNotes, matchingNotes, clusterBridges, nameMatches }
    })

    const filtered = q ? rows.filter((r) => r.nameMatches || r.matchingNotes.length > 0) : rows

    return [...filtered].sort((a, b) => {
      if (listSort === 'alpha') return a.name.localeCompare(b.name, locale)
      if (listSort === 'bridges') {
        const d = b.clusterBridges.length - a.clusterBridges.length
        return d !== 0 ? d : b.clusterNotes.length - a.clusterNotes.length
      }
      const d = b.clusterNotes.length - a.clusterNotes.length
      return d !== 0 ? d : a.name.localeCompare(b.name, locale)
    })
  }, [clusters, noteById, bridgeNotes, listFilter, listSort, locale, themeName])

  const filteredIsolatedClusters = useMemo(() => {
    const q = dashboardFilter.trim().toLowerCase()
    if (!q) return isolatedClusters
    return isolatedClusters.filter((c) => themeName(c).toLowerCase().includes(q))
  }, [isolatedClusters, dashboardFilter, themeName])

  const filteredBridgeList = useMemo(() => {
    const q = dashboardFilter.trim().toLowerCase()
    if (!q) return rankedBridges
    return rankedBridges.filter(
      (b) =>
        bridgeTitle(b).toLowerCase().includes(q) ||
        b.clustersConnected.some((cid) =>
          themeName(clusterById(cid), cid).toLowerCase().includes(q),
        ),
    )
  }, [rankedBridges, dashboardFilter, bridgeTitle, themeName, clusterById])

  const visibleIsolatedClusters =
    isolatedShowAll || dashboardFilter.trim()
      ? filteredIsolatedClusters
      : filteredIsolatedClusters.slice(0, DASHBOARD_PREVIEW)

  const visibleBridgeList =
    bridgesShowAll || dashboardFilter.trim()
      ? filteredBridgeList
      : filteredBridgeList.slice(0, DASHBOARD_PREVIEW)

  /** Shows at most 2 themes (the linked pair); the rest behind +N. */
  const getBridgeThemeSlice = useCallback(
    (clusterIds: number[]) => {
      const ranked = [...clusterIds].sort(
        (a, b) => (clusterById(b)?.noteIds.length ?? 0) - (clusterById(a)?.noteIds.length ?? 0),
      )
      return { primary: ranked.slice(0, 2), extraCount: Math.max(0, ranked.length - 2) }
    },
    [clusterById],
  )

  const graphLabels = useMemo<NetworkGraphLabels>(
    () => ({
      untitled: t('insightsView.unknownNote'),
      noteCount: (n: number) => tp('notesCount', n),
      themeFallback: (id: number) => t('insightsView.clusterFallback', { index: id }),
      percent: fmtPercent,
      mapLabel: t('insightsView.graphAriaLabel', {
        clusters: clusters.length,
        notes: notes.filter((n) => n.clusterId !== undefined && n.clusterId !== null).length,
        bridges: bridgeNotes.length,
      }),
      hint: t('appViews.insights.mapHint'),
      fitView: t('insightsView.fitGraphView'),
      zoomIn: t('appViews.insights.zoomIn'),
      zoomOut: t('appViews.insights.zoomOut'),
      filterPlaceholder: t('insightsView.legendFilterPlaceholder'),
    }),
    [t, tp, fmtPercent, clusters.length, notes, bridgeNotes.length],
  )

  // ─── Small elements ─────────────────────────────────────────────────────────

  const sectionTitleClass = 'text-[13px] font-semibold text-foreground'
  const showMoreClass = cn(
    'mt-1 self-start rounded-md px-2 py-1 -ms-2 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground',
    focusRing,
  )
  const fieldClass =
    'h-8 w-full rounded-full border border-border bg-card ps-8 pe-3 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20'

  const noteRow = (note: Note, size = 36) => (
    <li key={note.id}>
      <button
        type="button"
        onClick={() => handleNoteClick(note.id)}
        className={cn(
          'group flex w-full items-center gap-3 rounded-md py-2.5 text-start',
          focusRing,
        )}
      >
        <span className="shrink-0 overflow-hidden rounded-lg" style={{ width: size, height: size }}>
          <GeneratedCover square seed={note.id} hue={noteHue(note.id)} />
        </span>
        <span className="min-w-0 flex-1">
          <span
            dir="auto"
            className="block truncate text-start rtl:text-right text-sm font-medium text-foreground transition-colors duration-150 group-hover:text-primary motion-reduce:transition-none"
          >
            {note.title?.trim() || t('insightsView.unknownNote')}
          </span>
          <span
            dir="auto"
            className="block truncate text-start rtl:text-right text-xs text-muted-foreground"
          >
            {notebookLabel(note.id)}
          </span>
        </span>
      </button>
    </li>
  )

  const themePair = (ids: number[]) => {
    const { primary, extraCount } = getBridgeThemeSlice(ids)
    if (primary.length < 2) {
      return (
        <p className="mt-1 text-xs text-muted-foreground">
          {t('insightsView.bridgeNotes.needsResync')}
        </p>
      )
    }
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        {primary.map((cid, i) => (
          <span key={cid} className="contents">
            {i === 1 && (
              <span className="shrink-0 text-faint-foreground" aria-hidden>
                ↔
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setSelectedClusterId(String(cid))
              }}
              className={cn(
                'inline-flex max-w-[42%] items-center gap-1.5 rounded-sm hover:text-foreground',
                focusRing,
              )}
            >
              <span
                className="size-2 shrink-0 rounded-[3px]"
                style={{ backgroundColor: themeHue(cid).solid }}
                aria-hidden
              />
              <span dir="auto" className="text-start rtl:text-right truncate">
                {themeName(clusterById(cid), cid)}
              </span>
            </button>
          </span>
        ))}
        {extraCount > 0 && (
          <span className="tabular-nums">
            {t('insightsView.bridgeNotes.moreThemes', { count: extraCount })}
          </span>
        )}
      </div>
    )
  }

  const suggestionList = (items: BridgeSuggestion[]) => {
    const visible = suggestionsShowAll ? items.slice(0, 12) : items.slice(0, SUGGESTIONS_PREVIEW)
    return (
      <div className="flex flex-col">
        <ul className="divide-y divide-border border-y border-border">
          {visible.map((s) => {
            const key = `${s.clusterAId}-${s.clusterBId}`
            const busy = actingSuggestionKey === key
            return (
              <li key={key} className="group py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {s.clusterAName}{' '}
                    <span className="text-faint-foreground" aria-hidden>
                      ↔
                    </span>{' '}
                    {s.clusterBName}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={busy}
                    onClick={() => void handleDismissSuggestion(s)}
                    className="opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                    aria-label={t('insightsView.suggestions.dismiss')}
                    title={t('insightsView.suggestions.dismiss')}
                  >
                    <X size={14} />
                  </Button>
                </div>
                <h4
                  dir="auto"
                  className="mt-1 line-clamp-2 text-start rtl:text-right text-sm font-medium text-foreground"
                >
                  {s.suggestedTitle}
                </h4>
                <p
                  dir="auto"
                  className="mt-0.5 line-clamp-2 text-start rtl:text-right text-[13px] leading-relaxed text-muted-foreground"
                >
                  {s.suggestedContent}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleCreateSuggestion(s)}
                  className="mt-2.5 rounded-full"
                >
                  {busy ? (
                    <RefreshCw size={14} className="animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Plus size={14} />
                  )}
                  {t('insightsView.suggestions.createNote')}
                </Button>
              </li>
            )
          })}
        </ul>
        {items.length > SUGGESTIONS_PREVIEW && (
          <button
            type="button"
            onClick={() => setSuggestionsShowAll((v) => !v)}
            className={showMoreClass}
          >
            {suggestionsShowAll
              ? t('insightsView.legendShowLess')
              : t('insightsView.legendShowMore', {
                  count: Math.min(items.length, 12) - SUGGESTIONS_PREVIEW,
                })}
          </button>
        )}
      </div>
    )
  }

  const missingLinks = (items: BridgeSuggestion[], hint: string) => (
    <section className="flex flex-col gap-2">
      <h3 className={sectionTitleClass}>
        {t('appViews.insights.missingLinksTitle')}
        <span className="font-normal text-muted-foreground tabular-nums">
          {' '}
          · {fmtNumber(Math.min(items.length, 12))}
        </span>
      </h3>
      <p className="text-[13px] leading-[1.55] text-muted-foreground">{hint}</p>
      {items.length > 0 && (
        <Button
          type="button"
          variant="ai"
          onClick={() => setSuggestionsOpen((v) => !v)}
          aria-expanded={suggestionsOpen}
          className="self-start"
        >
          <Sparkles size={14} />
          {suggestionsOpen
            ? t('appViews.insights.hideSuggestions')
            : t('appViews.insights.seeSuggestions')}
        </Button>
      )}
      {suggestionsOpen && items.length > 0 && suggestionList(items)}
    </section>
  )

  const revealProps = {
    initial: prefersReducedMotion ? false : { opacity: 0, y: 4 },
    animate: { opacity: 1, y: 0 },
    exit: prefersReducedMotion ? undefined : { opacity: 0 },
    transition: { duration: 0.16, ease: 'easeOut' as const },
    className: 'flex flex-col gap-[22px]',
  }

  // ─── Render ───────────────────────────────────────────────────────────────────

  const hasThemes = !loading && clusters.length > 0 && !isCalculating
  const chevron = (open: boolean) =>
    open ? (
      <ChevronDown size={14} className="shrink-0 text-faint-foreground" aria-hidden />
    ) : (
      <ChevronRight
        size={14}
        className="shrink-0 text-faint-foreground rtl:-scale-x-100"
        aria-hidden
      />
    )

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-background custom-scrollbar lg:flex lg:overflow-hidden">
      {/* ── Main column ── */}
      <div className="flex min-w-0 flex-1 flex-col gap-6 px-5 pb-8 pt-6 sm:px-8 sm:pt-10 md:pb-10 lg:overflow-y-auto lg:px-14 lg:pt-11">
        <header className="flex flex-col gap-3">
          <h1 className="font-serif text-[56px] font-normal leading-[1.02] tracking-[-0.025em] text-foreground">
            {t('insightsView.title')}
          </h1>
          <p className="max-w-[680px] font-serif text-[20px] leading-[1.45] text-body-ink md:text-[21px]">
            {hasThemes ? intro : t('insightsView.subtitle')}
          </p>
        </header>

        {hasThemes && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
            <div
              className={segmentedTrackClass}
              role="radiogroup"
              aria-label={t('appViews.insights.viewLabel')}
            >
              <button
                type="button"
                role="radio"
                aria-checked={mapMode === 'map'}
                onClick={() => setMapMode('map')}
                className={segmentClass(mapMode === 'map')}
              >
                {t('appViews.insights.viewMap')}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mapMode === 'list'}
                onClick={() => {
                  setMapMode('list')
                  if (selectedClusterId) setExpandedListClusterId(selectedClusterId)
                }}
                className={segmentClass(mapMode === 'list')}
              >
                {t('insightsView.listView')}
              </button>
            </div>
            <div className="ms-auto flex items-center gap-2.5">
              {lastCalculated && (
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {t('appViews.insights.updatedAgo', { time: formatAgo(lastCalculated) })}
                </span>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={performAnalysis}
                disabled={isCalculating}
                title={analysisNotice}
                className="rounded-full border-foreground/15 px-3 font-normal text-body-ink"
              >
                {t('insightsView.resync')}
              </Button>
            </div>
          </div>
        )}

        {hasThemes && isStale && (
          <p className="-mt-2 flex items-start gap-2 text-[13px] leading-relaxed text-muted-foreground">
            <AlertCircle size={14} className="mt-0.5 shrink-0 text-warning" aria-hidden />
            {t('insightsView.staleResults')}
          </p>
        )}

        {/* ── Loading ── */}
        {loading && (
          <div
            className="flex h-[420px] items-center justify-center rounded-[20px] bg-surface-subtle"
            aria-busy="true"
          >
            <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
              <RefreshCw
                size={14}
                className="animate-spin text-faint-foreground motion-reduce:animate-none"
                aria-hidden
              />
              {t('insightsView.loading')}
            </div>
          </div>
        )}

        {/* ── Empty state ── */}
        {!loading && clusters.length === 0 && !isCalculating && (
          <div className="rounded-[20px] bg-surface-subtle">
            <ViewEmpty
              icon={<Network />}
              title={t('insightsView.emptyTitle')}
              description={
                embeddingStats && embeddingStats.total < 10
                  ? t('insightsView.emptyNeedMoreNotes', { count: 10 - embeddingStats.total })
                  : undefined
              }
              action={
                <div className="flex flex-col items-center gap-3">
                  <Button
                    type="button"
                    variant="ink"
                    onClick={performAnalysis}
                    disabled={isCalculating}
                  >
                    <RefreshCw size={14} aria-hidden />
                    {t('insightsView.analyzeNow')}
                  </Button>
                  {/* What the click does: notes sent to the AI service (consent asked first). */}
                  <p className="max-w-sm text-[13px] leading-[1.5] text-muted-foreground">
                    {analysisNotice}
                  </p>
                </div>
              }
            />
          </div>
        )}

        {/* ── Computing ── */}
        {isCalculating && !loading && (
          <div className="rounded-[20px] bg-surface-subtle" aria-live="polite">
            <ViewEmpty
              icon={<RefreshCw className="animate-spin motion-reduce:animate-none" />}
              title={t('insightsView.mappingTitle')}
              description={t('insightsView.mappingHint')}
            />
          </div>
        )}

        {/* ── Theme map ── */}
        {hasThemes && mapMode === 'map' && (
          <div className="rounded-[20px] bg-surface-subtle p-3">
            <div className="h-[480px] sm:h-[500px] xl:h-[560px]">
              <NetworkGraph
                notes={notes}
                clusters={clusters}
                bridgeNotes={bridgeNotes}
                onNoteSelect={handleNoteClick}
                selectedClusterId={selectedClusterId}
                onClusterSelect={setSelectedClusterId}
                labels={graphLabels}
              />
            </div>
          </div>
        )}

        {/* ── List view ── */}
        {hasThemes && mapMode === 'list' && (
          <div
            className="flex flex-col gap-3"
            role="region"
            aria-label={t('insightsView.listAriaLabel')}
          >
            <div className="flex min-w-0 gap-2">
              <div className="relative min-w-0 flex-1 sm:max-w-72">
                <Search
                  size={14}
                  className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-faint-foreground"
                  aria-hidden
                />
                <input
                  type="search"
                  value={listFilter}
                  onChange={(e) => setListFilter(e.target.value)}
                  placeholder={t('insightsView.listFilterPlaceholder')}
                  aria-label={t('insightsView.listFilterPlaceholder')}
                  className={fieldClass}
                />
              </div>
              <label className="relative flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-within:ring-2 focus-within:ring-ring sm:ms-auto">
                <ArrowUpDown size={14} className="text-faint-foreground" aria-hidden />
                <span className="sr-only">{t('insightsView.listSortLabel')}</span>
                <select
                  value={listSort}
                  onChange={(e) => setListSort(e.target.value as 'size' | 'alpha' | 'bridges')}
                  className="cursor-pointer appearance-none bg-transparent pe-1 font-medium text-foreground outline-none"
                  aria-label={t('insightsView.listSortLabel')}
                >
                  <option value="size">{t('insightsView.listSortSize')}</option>
                  <option value="bridges">{t('insightsView.listSortBridges')}</option>
                  <option value="alpha">{t('insightsView.listSortAlpha')}</option>
                </select>
              </label>
            </div>

            {listClusters.length === 0 ? (
              <ViewEmpty title={t('insightsView.listFilterEmpty')} className="py-12" />
            ) : (
              <ul className="rounded-[20px] bg-surface-subtle px-2 py-1.5 sm:px-3">
                {listClusters.map(
                  (
                    { cluster, name, clusterNotes, matchingNotes, clusterBridges, nameMatches },
                    idx,
                  ) => {
                    const isExpanded = expandedListClusterId === cluster.id
                    const isSelected = selectedClusterId === cluster.id
                    const displayNotes =
                      !listFilter.trim() || nameMatches ? clusterNotes : matchingNotes
                    const hue = themeHue(cluster.clusterId)
                    return (
                      <li key={cluster.id} className={cn(idx > 0 && 'border-t border-border')}>
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedListClusterId((prev) =>
                              prev === cluster.id ? null : cluster.id,
                            )
                            setSelectedClusterId(cluster.id)
                          }}
                          aria-expanded={isExpanded}
                          className={cn(
                            'my-1 flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-start transition-colors duration-150 hover:bg-background/70 motion-reduce:transition-none',
                            isSelected && 'bg-background shadow-[0_1px_2px_rgb(36_30_24/0.06)]',
                            focusRing,
                          )}
                        >
                          {chevron(isExpanded)}
                          <NotebookTile name={name} hue={hue} size={32} />
                          <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
                            <span
                              dir="auto"
                              className="min-w-0 flex-1 truncate text-start rtl:text-right font-serif text-xl leading-snug text-foreground"
                            >
                              {name}
                            </span>
                            <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                              {tp('notesCount', clusterNotes.length)}
                              {clusterBridges.length > 0 &&
                                ` · ${tp('bridgesCount', clusterBridges.length)}`}
                              {listFilter.trim() &&
                                matchingNotes.length > 0 &&
                                matchingNotes.length < clusterNotes.length && (
                                  <span className="text-foreground">
                                    {` · ${tp('filterMatches', matchingNotes.length)}`}
                                  </span>
                                )}
                            </span>
                          </span>
                        </button>

                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <motion.div
                              key="notes"
                              initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={prefersReducedMotion ? undefined : { height: 0, opacity: 0 }}
                              transition={{ duration: 0.16, ease: 'easeOut' }}
                              className="overflow-hidden"
                            >
                              {displayNotes.length === 0 ? (
                                <p className="pb-3 ps-[68px] text-[13px] text-muted-foreground">
                                  {t('insightsView.clusters.emptyCluster')}
                                </p>
                              ) : (
                                <ul className="pb-2 pe-2 ps-[68px]">
                                  {displayNotes.map((note) => noteRow(note, 32))}
                                </ul>
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </li>
                    )
                  },
                )}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* ── Panel: selected theme or overview ── */}
      {hasThemes && (
        <aside
          aria-label={
            selectedCluster
              ? t('insightsView.focusCluster.title')
              : t('appViews.insights.overviewTitle')
          }
          className="border-t border-border bg-surface-subtle/50 lg:w-[360px] lg:shrink-0 lg:overflow-y-auto lg:border-s lg:border-t-0"
        >
          <div className="flex flex-col gap-[22px] px-5 pb-8 pt-7 md:px-11 lg:px-[22px] lg:pt-[26px]">
            <AnimatePresence mode="wait" initial={false}>
              {selectedCluster && themeDetail ? (
                <motion.div key={`theme-${selectedCluster.id}`} {...revealProps}>
                  <div className="flex items-center gap-3">
                    <NotebookTile
                      name={themeName(selectedCluster)}
                      hue={themeHue(selectedCluster.clusterId)}
                      size={44}
                    />
                    <div className="min-w-0 flex-1">
                      <h2
                        dir="auto"
                        className="text-start rtl:text-right font-serif text-2xl font-normal leading-[1.15] text-foreground"
                      >
                        {themeName(selectedCluster)}
                      </h2>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {tp('notesCount', selectedCluster.noteIds.length)}
                        {themeDetail.notebookCount > 0 &&
                          ` · ${tp('notebooksCount', themeDetail.notebookCount)}`}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setSelectedClusterId(null)}
                      aria-label={t('insightsView.focusCluster.close')}
                      title={t('insightsView.focusCluster.close')}
                      className="self-start"
                    >
                      <X size={14} />
                    </Button>
                  </div>

                  {themeDescription && (
                    <p className="font-serif text-lg leading-[1.45] text-body-ink">
                      {themeDescription}
                    </p>
                  )}

                  <section className="flex flex-col">
                    <h3 className={cn(sectionTitleClass, 'mb-1.5')}>
                      {t('insightsView.clusters.centralNotes')}
                    </h3>
                    {themeDetail.members.length === 0 ? (
                      <p className="text-[13px] text-muted-foreground">
                        {t('insightsView.clusters.emptyCluster')}
                      </p>
                    ) : (
                      <ul className="divide-y divide-border border-y border-border">
                        {(themeNotesShowAll
                          ? themeDetail.members
                          : themeDetail.members.slice(0, THEME_NOTES_PREVIEW)
                        ).map((note) => noteRow(note))}
                      </ul>
                    )}
                    {themeDetail.members.length > THEME_NOTES_PREVIEW && (
                      <button
                        type="button"
                        onClick={() => setThemeNotesShowAll((v) => !v)}
                        className={cn(showMoreClass, 'mt-2')}
                      >
                        {themeNotesShowAll
                          ? t('insightsView.legendShowLess')
                          : tp('showAllNotes', themeDetail.members.length)}
                      </button>
                    )}
                  </section>

                  {themeDetail.bridges.length > 0 && (
                    <section className="flex flex-col gap-2.5 rounded-[14px] border border-border bg-card p-4">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-ai">
                        <Link2 size={12} aria-hidden />
                        {t('appViews.insights.bridgeNote')}
                        <span
                          className="ms-auto font-mono font-normal text-muted-foreground tabular-nums"
                          title={t('insightsView.bridgeNotes.scoreHint')}
                        >
                          {fmtPercent(themeDetail.bridges[0].bridgeScore)}
                        </span>
                      </span>
                      <p className="font-serif text-lg leading-[1.4] text-foreground">
                        {t('appViews.insights.bridgeLinks', {
                          title: bridgeTitle(themeDetail.bridges[0]),
                          themes: fmtList(
                            themeDetail.bridges[0].clustersConnected
                              .filter((cid) => String(cid) !== selectedCluster.id)
                              .map((cid) => themeName(clusterById(cid), cid)),
                          ),
                        })}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleNoteClick(themeDetail.bridges[0].noteId)}
                        className={cn(
                          'inline-flex items-center gap-1 self-start rounded-sm text-[13px] text-ai underline-offset-4 hover:underline',
                          focusRing,
                        )}
                      >
                        {t('appViews.insights.openNote')}
                        <ArrowRight size={13} className="rtl:rotate-180" aria-hidden />
                      </button>
                      {themeDetail.bridges.length > 1 && (
                        <ul className="mt-1 border-t border-border pt-2">
                          {themeDetail.bridges.slice(1).map((b) => (
                            <li key={b.noteId}>
                              <button
                                type="button"
                                onClick={() => handleNoteClick(b.noteId)}
                                className={cn(
                                  'flex w-full items-center gap-2 rounded-sm py-1 text-start text-[13px] text-foreground hover:text-primary',
                                  focusRing,
                                )}
                              >
                                <span
                                  dir="auto"
                                  className="min-w-0 flex-1 truncate text-start rtl:text-right"
                                >
                                  {bridgeTitle(b)}
                                </span>
                                <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                                  {fmtPercent(b.bridgeScore)}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}

                  {missingLinks(
                    themeDetail.themeSuggestions,
                    themeDetail.themeSuggestions.length > 0
                      ? tp('missingLinksTheme', themeDetail.themeSuggestions.length, {
                          themes: fmtList(themeDetail.suggestionTargets),
                        })
                      : t('appViews.insights.missingLinksNone'),
                  )}
                </motion.div>
              ) : (
                <motion.div key="overview" {...revealProps}>
                  <div>
                    <h2 className="font-serif text-2xl font-normal leading-[1.15] text-foreground">
                      {t('appViews.insights.overviewTitle')}
                    </h2>
                    <div className="mt-4 grid grid-cols-2">
                      <div className="pe-5">
                        <div className="font-serif text-3xl leading-none text-foreground tabular-nums">
                          {fmtNumber(clusters.length)}
                        </div>
                        <p className="mt-1.5 text-[13px] text-muted-foreground first-letter:uppercase">
                          {t('appViews.insights.statThemes')}
                        </p>
                      </div>
                      <div className="border-s border-border ps-5">
                        <div className="font-serif text-3xl leading-none text-foreground tabular-nums">
                          {fmtNumber(bridgeNotes.length)}
                        </div>
                        <p className="mt-1.5 text-[13px] text-muted-foreground first-letter:uppercase">
                          {t('appViews.insights.statBridges')}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="relative">
                    <Search
                      size={14}
                      className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-faint-foreground"
                      aria-hidden
                    />
                    <input
                      type="search"
                      value={dashboardFilter}
                      onChange={(e) => {
                        setDashboardFilter(e.target.value)
                        if (e.target.value.trim()) {
                          setBridgesShowAll(true)
                          setIsolatedShowAll(true)
                        }
                      }}
                      placeholder={t('insightsView.dashboardFilterPlaceholder')}
                      aria-label={t('insightsView.dashboardFilterPlaceholder')}
                      className={fieldClass}
                    />
                  </div>

                  {/* Bridge notes */}
                  <section className="flex flex-col">
                    <h3 className={sectionTitleClass}>
                      {t('appViews.insights.bridgeNotesTitle')}
                      <span className="font-normal text-muted-foreground tabular-nums">
                        {' '}
                        · {fmtNumber(filteredBridgeList.length)}
                      </span>
                    </h3>
                    <p className="mb-1.5 mt-1 text-[13px] leading-[1.55] text-muted-foreground">
                      {t('appViews.insights.bridgeNotesHint')}
                    </p>
                    {filteredBridgeList.length > 0 && (
                      <ul className="divide-y divide-border border-y border-border">
                        {visibleBridgeList.map((bridge) => (
                          <li
                            key={bridge.noteId}
                            onClick={() => handleNoteClick(bridge.noteId)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                handleNoteClick(bridge.noteId)
                              }
                            }}
                            tabIndex={0}
                            role="button"
                            className={cn('group cursor-pointer rounded-sm py-2.5', focusRing)}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <h4
                                dir="auto"
                                className="line-clamp-2 flex-1 text-start rtl:text-right text-sm font-medium text-foreground transition-colors duration-150 group-hover:text-primary motion-reduce:transition-none"
                              >
                                {bridgeTitle(bridge)}
                              </h4>
                              <span
                                className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums"
                                title={t('insightsView.bridgeNotes.scoreHint')}
                              >
                                {fmtPercent(bridge.bridgeScore)}
                              </span>
                            </div>
                            {themePair(bridge.clustersConnected)}
                          </li>
                        ))}
                      </ul>
                    )}
                    {!dashboardFilter.trim() && filteredBridgeList.length > DASHBOARD_PREVIEW && (
                      <button
                        type="button"
                        onClick={() => setBridgesShowAll((v) => !v)}
                        className={showMoreClass}
                      >
                        {bridgesShowAll
                          ? t('insightsView.legendShowLess')
                          : t('insightsView.legendShowMore', {
                              count: filteredBridgeList.length - DASHBOARD_PREVIEW,
                            })}
                      </button>
                    )}
                    {filteredBridgeList.length === 0 && (
                      <p className="text-[13px] text-muted-foreground">
                        {dashboardFilter.trim()
                          ? t('insightsView.listFilterEmpty')
                          : t('insightsView.bridgeNotes.empty')}
                      </p>
                    )}
                  </section>

                  {/* Isolated themes */}
                  <section className="flex flex-col">
                    <h3 className={sectionTitleClass}>
                      {t('insightsView.isolatedClusters.title', {
                        count: filteredIsolatedClusters.length,
                      })}
                    </h3>
                    <p className="mb-1.5 mt-1 text-[13px] leading-[1.55] text-muted-foreground">
                      {t('insightsView.tipIsolatedAction')}
                    </p>
                    {filteredIsolatedClusters.length > 0 && (
                      <ul className="divide-y divide-border border-y border-border">
                        {visibleIsolatedClusters.map((c) => (
                          <li key={c.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedClusterId(c.id)}
                              className={cn(
                                'group flex w-full items-center gap-3 rounded-sm py-2 text-start',
                                focusRing,
                              )}
                            >
                              <NotebookTile
                                name={themeName(c)}
                                hue={themeHue(c.clusterId)}
                                size={28}
                              />
                              <span
                                dir="auto"
                                className="min-w-0 flex-1 truncate text-start rtl:text-right text-sm text-foreground transition-colors duration-150 group-hover:text-primary motion-reduce:transition-none"
                              >
                                {themeName(c)}
                              </span>
                              <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                                {tp('notesCount', c.noteIds.length)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {!dashboardFilter.trim() &&
                      filteredIsolatedClusters.length > DASHBOARD_PREVIEW && (
                        <button
                          type="button"
                          onClick={() => setIsolatedShowAll((v) => !v)}
                          className={showMoreClass}
                        >
                          {isolatedShowAll
                            ? t('insightsView.legendShowLess')
                            : t('insightsView.legendShowMore', {
                                count: filteredIsolatedClusters.length - DASHBOARD_PREVIEW,
                              })}
                        </button>
                      )}
                    {filteredIsolatedClusters.length === 0 && (
                      <p className="text-[13px] text-muted-foreground">
                        {dashboardFilter.trim()
                          ? t('insightsView.listFilterEmpty')
                          : t('insightsView.isolatedClusters.empty')}
                      </p>
                    )}
                  </section>

                  {missingLinks(
                    suggestions,
                    suggestions.length > 0
                      ? tp('missingLinksAll', Math.min(suggestions.length, 12))
                      : t('appViews.insights.suggestionsEmpty'),
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Theme update, collapsed by default */}
            <section className="border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setRecalcOpen((v) => !v)}
                aria-expanded={recalcOpen}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-md py-1 text-start',
                  focusRing,
                )}
              >
                <h3 className="truncate text-[13px] font-medium text-muted-foreground">
                  {t('insightsView.recalcSystem.title')}
                </h3>
                {chevron(recalcOpen)}
              </button>
              <AnimatePresence initial={false}>
                {recalcOpen && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={prefersReducedMotion ? undefined : { height: 0, opacity: 0 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    <dl className="mt-3 space-y-2 text-[13px]">
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">
                          {t('insightsView.recalcSystem.scheduledCron')}
                        </dt>
                        <dd className="flex items-center gap-1.5 font-mono text-xs text-foreground tabular-nums">
                          <Clock size={14} className="text-faint-foreground" aria-hidden /> 04:00
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">
                          {t('insightsView.recalcSystem.lastSync')}
                        </dt>
                        <dd className="font-mono text-xs text-foreground tabular-nums">
                          {lastCalculated
                            ? lastCalculated.toLocaleString(locale, {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              })
                            : '—'}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">
                          {t('appViews.insights.indexedNotes')}
                        </dt>
                        <dd className="font-mono text-xs text-foreground tabular-nums">
                          {embeddingStats
                            ? `${fmtNumber(embeddingStats.indexed)} / ${fmtNumber(embeddingStats.total)}`
                            : '—'}
                        </dd>
                      </div>
                    </dl>
                    {embeddingStats && embeddingStats.indexed < embeddingStats.total && (
                      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                        {t('insightsView.embeddingsHint', {
                          indexed: embeddingStats.indexed,
                          total: embeddingStats.total,
                        })}
                      </p>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void handleReindexEmbeddings()}
                      disabled={isReindexing || isCalculating}
                      className="mt-3 rounded-full"
                    >
                      {isReindexing ? (
                        <RefreshCw size={14} className="animate-spin motion-reduce:animate-none" />
                      ) : (
                        <Database size={14} />
                      )}
                      {isReindexing ? t('insightsView.mapping') : t('insightsView.resync')}
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </div>
        </aside>
      )}

      {/* ── Peek panel ── */}
      <NotePeekPanel
        note={peek.note}
        blockId={peek.blockId}
        loading={peek.loading}
        mode="overlay"
        onClose={peek.close}
        onOpenFully={(n) => {
          router.push(`/home?openNote=${n.id}`)
          peek.close()
        }}
      />
    </div>
  )
}
