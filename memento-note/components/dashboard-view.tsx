'use client'

import { useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useReducedMotion } from 'motion/react'
import { Loader2, NotebookPen, PenLine, Sparkles } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { useNotebooks } from '@/context/notebooks-context'
import { cn } from '@/lib/utils'
import { openAssistant } from '@/lib/ai/assistant-availability'
import { Button } from '@/components/ui/button'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { redirectToAiConsentSettings } from '@/lib/consent/ai-consent-redirect'
import { createNote } from '@/app/actions/notes'
import { useOpenJournalDay } from '@/hooks/use-open-journal-day'
import { emitNoteChange } from '@/lib/note-change-sync'
import { addExampleNotes } from '@/components/onboarding/add-example-notes'
import { toast } from 'sonner'
import { IntelligenceHub } from '@/components/intelligence-hub'
import { useDashboardLayout, DashboardCustomizeMenu } from '@/components/dashboard-widget-grid'
import { DashboardWidgetBoard } from '@/components/dashboard-widget-board'
import {
  AI_DASHBOARD_WIDGET_IDS,
  FIXED_DASHBOARD_WIDGET_IDS,
  type DashboardWidgetId,
} from '@/lib/dashboard/layout'
import { ViewFrame, VIEW_TOP_CLASS } from '@/components/view-header'
import { DashboardActionStrip } from '@/components/dashboard-action-strip'
import { DashboardResumeHero } from '@/components/dashboard-resume-hero'
import { DashboardMindOrbit } from '@/components/dashboard-mind-orbit'
import { DashboardAgentCarousel } from '@/components/dashboard-agent-carousel'
import { DashboardSentimentChip } from '@/components/dashboard-sentiment-chip'
import { DashboardNextPaths } from '@/components/dashboard-next-paths'
import {
  DashboardDailyReview,
  DashboardOpenLoops,
  DashboardDailyNoteWidget,
  DashboardLinkSuggestions,
  DashboardBridgesWidget,
} from '@/components/dashboard-path-widgets'
import type { DashboardPath } from '@/lib/dashboard/path-types'
import { buildFastPathsFromBriefing } from '@/lib/dashboard/paths-fast'
import { pathNoteTitle, pickFocusNote } from '@/lib/dashboard/path-title'
import {
  DashboardInboxWidget,
  DashboardRevisionWidget,
  DashboardStatsWidget,
  DashboardAgentActivityWidget,
  DashboardGmailWidget,
  DashboardPinnedWidget,
  DashboardActivityWidget,
  DashboardFlashcardsProgressWidget,
  DashboardRemindersWidget,
} from '@/components/dashboard-catalog-widgets'
import {
  DashboardMeetingCard,
  DashboardNextReminderCard,
  useNextMeeting,
} from '@/components/dashboard-meeting'
import {
  DashboardDateLine,
  DashboardGreeting,
  DashboardMorningSummary,
  type MorningSummaryInput,
} from '@/components/dashboard-today-header'
import {
  capitalize,
  firstNameOf,
  formatRelativeTime,
  formatShortWhen,
  isSameDay,
  localeForLanguage,
  parseImages,
  plainExcerpt,
  useIsNarrow,
} from '@/components/dashboard-today-format'
import { getNoteFeedImage } from '@/lib/note-preview'
import type { Note } from '@/lib/types'
import { ScanEye, Search, Zap, CloudRain, Waves, HeartPulse, Lightbulb, Brain } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

// Opening it never calls the AI: the analysis starts on its own button.
const BatchOrganizationDialog = dynamic(
  () =>
    import('@/components/batch-organization-dialog').then((m) => ({
      default: m.BatchOrganizationDialog,
    })),
  { ssr: false },
)

/** One shared empty list: a new one on each render would recompute everything that depends on it. */
const NONE: never[] = []

interface BriefingPinnedNote {
  id: string
  title: string | null
  excerpt?: string
  notebookId: string | null
  updatedAt: string
  notebook?: { id: string; name: string; color: string | null; icon: string | null } | null
}

interface ActivityDay {
  date: string
  count: number
}

interface DashboardOpenLoopItem {
  id: string
  title: string | null
  notebookId: string | null
  daysStale: number
}

interface BriefingNote {
  id: string
  title: string | null
  content: string
  color: string
  notebookId: string | null
  updatedAt: string
  notebook: { id: string; name: string; color: string | null; icon: string | null } | null
  /** JSON string (raw row) or array: the note's attached images. */
  images?: unknown
}

interface BriefingInsight {
  id: string
  insight: string
  score: number
  date: string
  viewed: boolean
  note1: { id: string; title: string | null }
  note2: { id: string; title: string | null }
  note1Excerpt?: string
  note2Excerpt?: string
}

interface BridgeSuggestionItem {
  clusterAId: number
  clusterBId: number
  clusterAName: string
  clusterBName: string
  suggestedTitle: string
  suggestedContent: string
  justification: string
}

interface BriefingAiStatus {
  consent: boolean
  memoryEchoEnabled: boolean
  providerReady: boolean
  active: boolean
}

interface BriefingAgentAction {
  id: string
  agentName: string
  agentType: string
  result: string | null
  createdAt: string
}

interface AgentSuggestionItem {
  id: string
  topic: string
  reason: string
  suggestedType: string
  suggestedFrequency: string
  relatedNoteCount: number
  clusterId: number | null
}

interface BriefingReminder {
  id: string
  title: string
  reminder: string | null
  notebookId: string | null
}

interface SentimentData {
  available: boolean
  dominantEmotion?: string
  sentimentScore?: number
  emotions?: Record<string, number>
  summary?: string
  topTopic?: string
  relatedNotes?: Array<{ id: string; title: string | null; notebookId: string | null }>
}

interface MindMapData {
  clusters: { clusterId: number; name?: string; noteIds: string[] }[]
  bridgeNotes: {
    noteId: string
    bridgeScore: number
    clusterNames?: string[]
    note?: { id: string; title: string | null; content?: string }
  }[]
  cached: boolean
  totalNotes: number
}

interface DashboardViewProps {
  onNoteSelect: (noteId: string, notebookId: string | null, peekNoteId?: string | null) => void
}

interface GmailStatus {
  connected: boolean
  recentCaptures: number
}

/** Icon per emotion. No colour of its own: the mood module uses the AI colour. */
const EMOTION_META: Record<string, { Icon: LucideIcon }> = {
  focused: { Icon: ScanEye },
  curious: { Icon: Search },
  enthusiastic: { Icon: Zap },
  frustrated: { Icon: CloudRain },
  calm: { Icon: Waves },
  anxious: { Icon: HeartPulse },
  creative: { Icon: Lightbulb },
  reflective: { Icon: Brain },
}

// ─── Main ─────────────────────────────────────────────

/** Runs `onShown` once the sentiment widget is actually on screen. */
function SentimentWhenShown({ onShown, children }: { onShown: () => void; children: ReactNode }) {
  useEffect(() => {
    const run = () => onShown()
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(run, { timeout: 2500 })
      return () => cancelIdleCallback(id)
    }
    const t = setTimeout(run, 400)
    return () => clearTimeout(t)
  }, [onShown])
  return <>{children}</>
}

export function DashboardView({ onNoteSelect }: DashboardViewProps) {
  const router = useRouter()
  const { t, language } = useLanguage()
  const { hasAiConsent, requestAiConsent } = useAiConsent()
  const prefersReducedMotion = useReducedMotion()
  const dashboardLayout = useDashboardLayout()
  const { data: session, update: updateSession } = useSession()
  // Right after signing in, the client session can still be the signed-out one (the provider
  // was mounted on the login page): refresh it once so the greeting gets the first name.
  const sessionRefreshed = useRef(false)
  useEffect(() => {
    if (session?.user?.name || sessionRefreshed.current) return
    sessionRefreshed.current = true
    void updateSession()
  }, [session?.user?.name, updateSession])
  const { notebooks, isLoading: notebooksLoading } = useNotebooks()
  const { openDay, opening: openingDay } = useOpenJournalDay()
  const meeting = useNextMeeting(notebooks, notebooksLoading)
  const [organizeOpen, setOrganizeOpen] = useState(false)
  const narrow = useIsNarrow()

  const scrollToWidget = (id: string) => {
    document.getElementById(`dashboard-widget-${id}`)?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }

  const [data, setData] = useState<{
    recentNotes: BriefingNote[]
    inboxCount: number
    inboxPreview?: Array<{
      id: string
      title: string | null
      excerpt?: string
      notebookId: string | null
      updatedAt?: string
    }>
    dueFlashcards: number
    upcomingReminders: BriefingReminder[]
    insights: BriefingInsight[]
    agentActions: BriefingAgentAction[]
    agentSuggestions?: AgentSuggestionItem[]
    bridgeSuggestions?: BridgeSuggestionItem[]
    gmail?: GmailStatus
    ai?: BriefingAiStatus
    pinnedNotes?: BriefingPinnedNote[]
    writingActivity?: ActivityDay[]
  } | null>(null)
  const [paths, setPaths] = useState<DashboardPath[]>([])
  const [openLoops, setOpenLoops] = useState<DashboardOpenLoopItem[]>([])
  const [pathsEnriching, setPathsEnriching] = useState(false)
  const [flashcardStats, setFlashcardStats] = useState<{
    retentionRate: number
    streak: number
    totalCards: number
    /** Reviews per day, last 7 days (today last); null when the API gives no heatmap. */
    lastDays: number[] | null
  } | null>(null)
  const [sentiment, setSentiment] = useState<SentimentData | null>(null)
  const [mindMap, setMindMap] = useState<MindMapData | null>(null)
  const [mindMapLoading, setMindMapLoading] = useState(true)
  const [sentimentLoading, setSentimentLoading] = useState(true)
  const [captureText, setCaptureText] = useState('')
  const [askText, setAskText] = useState('')
  const [capturing, setCapturing] = useState(false)
  const [captureError, setCaptureError] = useState(false)
  const [captureFocused, setCaptureFocused] = useState(false)
  const capturingLockRef = useRef(false)
  const [inboxPulse, setInboxPulse] = useState(0)
  const [actingSuggestionId, setActingSuggestionId] = useState<string | null>(null)
  const [createdAgent, setCreatedAgent] = useState<{ id: string | null; topic: string } | null>(
    null,
  )
  const [echoRefreshing, setEchoRefreshing] = useState(false)
  const [dismissingInsightId, setDismissingInsightId] = useState<string | null>(null)
  const [actingBridgeSuggestionKey, setActingBridgeSuggestionKey] = useState<string | null>(null)
  const [briefingError, setBriefingError] = useState(false)

  const loadBriefing = useCallback(async () => {
    try {
      const res = await fetch('/api/briefing', { cache: 'no-store' })
      if (res.ok) {
        setData(await res.json())
        setBriefingError(false)
      } else {
        setBriefingError(true)
      }
    } catch {
      setBriefingError(true)
    }
  }, [])

  const loadPaths = useCallback(async (briefing: NonNullable<typeof data>) => {
    setPathsEnriching(true)
    try {
      const focus = pickFocusNote(briefing.recentNotes)
      const res = await fetch('/api/briefing/paths', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recentNote: focus
            ? {
                id: focus.id,
                title: focus.title,
                content: focus.content,
                notebookId: focus.notebookId,
              }
            : null,
          inboxCount: briefing.inboxCount,
          dueFlashcards: briefing.dueFlashcards,
          insights: briefing.insights,
          bridgeSuggestions: briefing.bridgeSuggestions ?? [],
          agentSuggestions: briefing.agentSuggestions ?? [],
        }),
        cache: 'no-store',
      })
      if (res.ok) {
        const json = await res.json()
        setPaths(json.paths ?? [])
        setOpenLoops(json.openLoops ?? [])
      }
    } catch {
      /* enriched paths are optional: the fast ones stay on screen */
    } finally {
      setPathsEnriching(false)
    }
  }, [])

  /** Reloads the briefing, then enriches the paths (avoids calling loadPaths() without argument). */
  const reloadBriefingAndPaths = useCallback(async () => {
    try {
      const res = await fetch('/api/briefing', { cache: 'no-store' })
      if (!res.ok) {
        setBriefingError(true)
        return
      }
      const briefing = await res.json()
      setData(briefing)
      setBriefingError(false)
      setPaths(
        buildFastPathsFromBriefing({
          recentNotes: (briefing.recentNotes ?? []).map((n: BriefingNote) => ({
            id: n.id,
            title: n.title,
            content: n.content,
            notebookId: n.notebookId,
          })),
          inboxCount: briefing.inboxCount ?? 0,
          dueFlashcards: briefing.dueFlashcards ?? 0,
          insights: briefing.insights ?? [],
          bridgeSuggestions: briefing.bridgeSuggestions ?? [],
          agentSuggestions: briefing.agentSuggestions ?? [],
        }),
      )
      await loadPaths(briefing)
    } catch {
      setBriefingError(true)
    }
  }, [loadPaths])

  const loadSentiment = useCallback(async () => {
    try {
      const res = await fetch('/api/briefing/sentiment', { cache: 'no-store' })
      if (res.ok) {
        setSentiment(await res.json())
      }
    } catch {
      /* the sentiment widget shows its empty state */
    } finally {
      setSentimentLoading(false)
    }
  }, [])

  const loadMindMap = useCallback(async () => {
    try {
      const res = await fetch('/api/clusters?lite=1', { cache: 'no-store' })
      if (res.ok) {
        const json = await res.json()
        setMindMap({
          clusters: json.clusters || [],
          bridgeNotes: json.bridgeNotes || [],
          cached: !!json.cached,
          totalNotes: json.totalNotes || 0,
        })
      }
    } catch {
      // the mind map is optional: the widget keeps its empty state
    } finally {
      setMindMapLoading(false)
    }
  }, [])

  useEffect(() => {
    loadBriefing()
    loadMindMap()
    fetch('/api/flashcards/stats', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        // The heatmap is keyed by UTC day (see /api/flashcards/stats).
        const heat = Array.isArray(json?.heatmap)
          ? new Map<string, number>(
              (json.heatmap as { date: string; count: number }[]).map((d) => [d.date, d.count]),
            )
          : null
        const lastDays = heat
          ? Array.from(
              { length: 7 },
              (_, i) =>
                heat.get(new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10)) ?? 0,
            )
          : null
        setFlashcardStats({
          retentionRate: json?.retentionRate ?? 0,
          streak: json?.streak ?? 0,
          totalCards: json?.totalCards ?? 0,
          lastDays,
        })
      })
      .catch(() => {
        setFlashcardStats({ retentionRate: 0, streak: 0, totalCards: 0, lastDays: null })
      })
  }, [loadBriefing, loadMindMap])

  // Fast paths as soon as the briefing arrives, then enrichment in the background
  useEffect(() => {
    if (!data) return
    setPaths(
      buildFastPathsFromBriefing({
        recentNotes: data.recentNotes.map((n) => ({
          id: n.id,
          title: n.title,
          content: n.content,
          notebookId: n.notebookId,
        })),
        inboxCount: data.inboxCount,
        dueFlashcards: data.dueFlashcards,
        insights: data.insights,
        bridgeSuggestions: data.bridgeSuggestions ?? [],
        agentSuggestions: data.agentSuggestions ?? [],
      }),
    )
    void loadPaths(data)
  }, [data, loadPaths])

  // Sentiment calls the model: only when its widget is on screen and AI is allowed
  // (see SentimentWhenShown in renderWidget), never for a hidden widget.
  const sentimentRequestedRef = useRef(false)
  const requestSentiment = useCallback(() => {
    if (sentimentRequestedRef.current || !hasAiConsent) {
      if (!hasAiConsent) setSentimentLoading(false)
      return
    }
    sentimentRequestedRef.current = true
    void loadSentiment()
  }, [hasAiConsent, loadSentiment])

  const aiStatus = data?.ai
  const aiActive = aiStatus?.active ?? false
  const inboxCount = data?.inboxCount ?? 0
  const dueFlashcards = data?.dueFlashcards ?? 0
  const reminders = data?.upcomingReminders ?? NONE
  const insights = data?.insights ?? NONE
  const agentActions = data?.agentActions ?? NONE
  const agentSuggestions = data?.agentSuggestions ?? []
  const bridgeSuggestions = data?.bridgeSuggestions ?? NONE
  const gmail = data?.gmail
  const pinnedNotes = data?.pinnedNotes ?? []
  const writingActivity = data?.writingActivity ?? []
  const recentNotes = data?.recentNotes ?? NONE
  const pathsList = useMemo(
    () =>
      paths
        .filter((p) => p.type !== 'organize' && p.type !== 'review')
        // The server sends the journal entry as "2026-10-25 / daily": show it in the user's language.
        .map((p) =>
          p.type === 'daily'
            ? {
                ...p,
                title: capitalize(
                  new Intl.DateTimeFormat(language, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  }).format(new Date()),
                  language,
                ),
                description: t('homeDashboard.dailyJournalHint'),
              }
            : p,
        ),
    [paths, language, t],
  )
  const pathBridgeKeys = useMemo(
    () =>
      pathsList
        .filter((p) => p.type === 'bridge' && p.clusterAId != null && p.clusterBId != null)
        .map((p) => `${p.clusterAId}-${p.clusterBId}`),
    [pathsList],
  )
  const focusNote = useMemo(() => pickFocusNote(recentNotes), [recentNotes])
  const openLoopsList = openLoops
  const briefingLoading = data === null
  const pathsLoading = data === null
  const pathsDetailLoading = pathsEnriching
  const topBridgeNotes = useMemo(
    () => (mindMap?.bridgeNotes ?? []).slice(0, 3),
    [mindMap?.bridgeNotes],
  )
  const dateLocale = localeForLanguage(language)

  const discoveryCount = useMemo(() => {
    const fresh = insights.filter((i) => !i.viewed).length
    return fresh + bridgeSuggestions.length + agentActions.length
  }, [insights, bridgeSuggestions, agentActions])
  /** "links found": new connections and bridge ideas (agent runs are not links). */
  const linksCount = useMemo(
    () => insights.filter((i) => !i.viewed).length + bridgeSuggestions.length,
    [insights, bridgeSuggestions],
  )

  const themeCount = mindMap?.clusters.length ?? 0

  // "Resume" leaves out the notes already listed just above in "To sort".
  const inboxPreviewIds = useMemo(
    () => new Set((data?.inboxPreview ?? []).map((n) => n.id)),
    [data?.inboxPreview],
  )
  const resumeNotes = useMemo(
    () =>
      recentNotes.flatMap((n) => {
        if (inboxPreviewIds.has(n.id)) return []
        const displayTitle = pathNoteTitle(n.title, n.content)
        if (!displayTitle) return []
        return [
          {
            id: n.id,
            title: displayTitle,
            excerpt: plainExcerpt(n.content, 180),
            notebookName: n.notebook?.name || t('homeDashboard.inbox'),
            notebookColor: n.notebook?.color ?? null,
            updatedAt: n.updatedAt,
            notebookId: n.notebookId,
            cover: getNoteFeedImage({
              images: parseImages(n.images),
              content: n.content,
            } as unknown as Note),
          },
        ]
      }),
    [recentNotes, inboxPreviewIds, t],
  )

  const handleCapture = useCallback(async () => {
    const text = captureText.trim()
    if (!text || capturingLockRef.current) return
    capturingLockRef.current = true
    setCapturing(true)
    setCaptureError(false)
    try {
      const words = text.split(/\s+/)
      const title = words.slice(0, 5).join(' ') + (words.length > 5 ? '…' : '')
      const note = await createNote({ title, content: `<p>${text.replace(/</g, '&lt;')}</p>` })
      if (note) {
        emitNoteChange({ type: 'created', note })
        setCaptureText('')
        setInboxPulse((p) => p + 1)
        setData((prev) => (prev ? { ...prev, inboxCount: prev.inboxCount + 1 } : prev))
        toast.success(t('homeDashboard.captured'), { duration: 2000 })
      } else {
        setCaptureError(true)
        toast.error(t('homeDashboard.captureError'))
      }
    } catch {
      setCaptureError(true)
      toast.error(t('homeDashboard.captureError'))
    } finally {
      capturingLockRef.current = false
      setCapturing(false)
    }
  }, [captureText, t])

  const [addingExample, setAddingExample] = useState(false)
  const showExample = useCallback(async () => {
    if (addingExample) return
    setAddingExample(true)
    try {
      await addExampleNotes(language)
      // Once per account: the page, the sidebar and the note index all start from the new notes.
      window.location.reload()
    } catch {
      toast.error(t('onboarding.demo_notes_failed'))
      setAddingExample(false)
    }
  }, [addingExample, language, t])

  const handleCaptureKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.key === 'Process') return
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleCapture()
    }
  }

  const markInsightViewed = useCallback(async (insightId: string) => {
    await fetch('/api/ai/echo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'view', insightId }),
    }).catch(() => {})
    setData((prev) =>
      prev
        ? {
            ...prev,
            insights: prev.insights.map((i) => (i.id === insightId ? { ...i, viewed: true } : i)),
          }
        : prev,
    )
  }, [])

  const handleOpenFromInsight = useCallback(
    async (insight: BriefingInsight, noteId: string, peekNoteId?: string | null) => {
      await markInsightViewed(insight.id)
      const peek = peekNoteId && peekNoteId !== noteId ? peekNoteId : undefined
      onNoteSelect(noteId, null, peek)
    },
    [markInsightViewed, onNoteSelect],
  )

  const handleDismissInsight = useCallback(
    async (insight: BriefingInsight) => {
      setDismissingInsightId(insight.id)
      try {
        const res = await fetch('/api/ai/echo/dismiss', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ noteId: insight.note1.id, connectedNoteId: insight.note2.id }),
        })
        if (!res.ok) throw new Error()
        setData((prev) =>
          prev ? { ...prev, insights: prev.insights.filter((i) => i.id !== insight.id) } : prev,
        )
      } catch {
        toast.error(t('homeDashboard.captureError'))
      } finally {
        setDismissingInsightId(null)
      }
    },
    [t],
  )

  const handleRefreshEcho = useCallback(async () => {
    const consented = await requestAiConsent()
    if (!consented) return
    setEchoRefreshing(true)
    try {
      const res = await fetch('/api/ai/echo')
      const json = await res.json()
      if (res.status === 403 && json.code === 'ai_consent_required') {
        redirectToAiConsentSettings(router)
        return
      }
      if (!res.ok) throw new Error(json.error)
      if (json.insight) {
        await reloadBriefingAndPaths()
        toast.success(t('homeDashboard.echoFound'))
      } else {
        toast.info(t('homeDashboard.echoNone'))
      }
    } catch {
      toast.error(t('homeDashboard.echoFailed'))
    } finally {
      setEchoRefreshing(false)
    }
  }, [requestAiConsent, reloadBriefingAndPaths, t, router])

  const handleEnableAi = useCallback(async () => {
    await requestAiConsent()
    await reloadBriefingAndPaths()
  }, [requestAiConsent, reloadBriefingAndPaths])

  const handleDismissBridgeSuggestion = useCallback(
    async (s: BridgeSuggestionItem) => {
      const key = `${s.clusterAId}-${s.clusterBId}`
      setActingBridgeSuggestionKey(key)
      try {
        const res = await fetch('/api/bridge-notes', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clusterAId: s.clusterAId, clusterBId: s.clusterBId }),
        })
        if (!res.ok) throw new Error()
        setData((prev) =>
          prev
            ? {
                ...prev,
                bridgeSuggestions:
                  prev.bridgeSuggestions?.filter(
                    (x) => !(x.clusterAId === s.clusterAId && x.clusterBId === s.clusterBId),
                  ) ?? [],
              }
            : prev,
        )
      } catch {
        toast.error(t('homeDashboard.captureError'))
      } finally {
        setActingBridgeSuggestionKey(null)
      }
    },
    [t],
  )

  const handleCreateBridgeSuggestion = useCallback(
    async (s: BridgeSuggestionItem) => {
      const key = `${s.clusterAId}-${s.clusterBId}`
      setActingBridgeSuggestionKey(key)
      try {
        const html = `<p>${s.suggestedContent.replace(/</g, '&lt;')}</p>`
        const note = await createNote({ title: s.suggestedTitle, content: html })
        if (!note) throw new Error()
        emitNoteChange({ type: 'created', note })
        await fetch('/api/bridge-notes', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clusterAId: s.clusterAId, clusterBId: s.clusterBId }),
        }).catch(() => {})
        setData((prev) =>
          prev
            ? {
                ...prev,
                bridgeSuggestions:
                  prev.bridgeSuggestions?.filter(
                    (x) => !(x.clusterAId === s.clusterAId && x.clusterBId === s.clusterBId),
                  ) ?? [],
              }
            : prev,
        )
        toast.success(t('homeDashboard.bridgeNoteCreated'))
        onNoteSelect(note.id, note.notebookId ?? null)
      } catch {
        toast.error(t('homeDashboard.captureError'))
      } finally {
        setActingBridgeSuggestionKey(null)
      }
    },
    [onNoteSelect, t],
  )

  const formatAgentFrequency = useCallback(
    (frequency: string) => {
      const key = `agents.frequencies.${frequency.toLowerCase()}`
      const label = t(key)
      return label !== key ? label : frequency
    },
    [t],
  )

  const handleAcceptSuggestion = useCallback(
    async (id: string) => {
      setActingSuggestionId(id)
      const topic = data?.agentSuggestions?.find((s) => s.id === id)?.topic ?? ''
      try {
        const res = await fetch(`/api/agents/suggestions/${id}/accept`, { method: 'POST' })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error)
        setData((prev) =>
          prev
            ? { ...prev, agentSuggestions: prev.agentSuggestions?.filter((s) => s.id !== id) ?? [] }
            : prev,
        )
        setCreatedAgent({ id: json.agentId ?? null, topic })
        toast.success(t('homeDashboard.agentCreated'))
      } catch {
        toast.error(t('homeDashboard.agentFailed'))
      } finally {
        setActingSuggestionId(null)
      }
    },
    [t, data?.agentSuggestions],
  )

  const handleDismissSuggestion = useCallback(
    async (id: string) => {
      setActingSuggestionId(id)
      try {
        const res = await fetch(`/api/agents/suggestions/${id}/dismiss`, { method: 'POST' })
        if (!res.ok) throw new Error()
        setData((prev) =>
          prev
            ? { ...prev, agentSuggestions: prev.agentSuggestions?.filter((s) => s.id !== id) ?? [] }
            : prev,
        )
      } catch {
        toast.error(t('homeDashboard.captureError'))
      } finally {
        setActingSuggestionId(null)
      }
    },
    [t],
  )

  const handlePathAction = useCallback(
    (path: DashboardPath) => {
      switch (path.actionKey) {
        case 'continue':
          if (path.noteId) onNoteSelect(path.noteId, path.notebookId ?? null)
          break
        case 'compare':
          if (path.noteId) onNoteSelect(path.noteId, path.notebookId ?? null, path.note2Id)
          break
        case 'addLink':
          if (path.noteId) onNoteSelect(path.noteId, path.notebookId ?? null, path.note2Id)
          break
        case 'openInsight': {
          const insight = insights.find((i) => i.id === path.insightId)
          if (insight && path.noteId) handleOpenFromInsight(insight, path.noteId, path.note2Id)
          break
        }
        case 'createBridge': {
          const bridge = bridgeSuggestions.find(
            (b) => b.clusterAId === path.clusterAId && b.clusterBId === path.clusterBId,
          )
          if (bridge) handleCreateBridgeSuggestion(bridge)
          break
        }
        case 'createAgent':
          if (path.agentSuggestionId) handleAcceptSuggestion(path.agentSuggestionId)
          break
        case 'exploreTheme':
          router.push('/insights')
          break
        case 'organizeInbox':
          router.push('/home?forceList=1')
          break
        case 'reviewCards':
          router.push('/revision')
          break
        case 'openDaily':
          void openDay()
          break
        default:
          break
      }
    },
    [
      onNoteSelect,
      t,
      insights,
      handleOpenFromInsight,
      bridgeSuggestions,
      handleCreateBridgeSuggestion,
      handleAcceptSuggestion,
      router,
      openDay,
    ],
  )

  const dailyReviewItems = useMemo(
    () => [
      {
        key: 'inbox',
        label: t('homeDashboard.dailyReviewInbox'),
        done: inboxCount === 0,
        count: inboxCount,
        onClick: () => router.push('/home?forceList=1'),
      },
      {
        key: 'discoveries',
        label: t('homeDashboard.dailyReviewDiscoveries'),
        done: discoveryCount === 0,
        count: discoveryCount,
        onClick: () => scrollToWidget('intelligence'),
      },
      {
        key: 'connection',
        label: t('homeDashboard.dailyReviewConnection'),
        // Ticked when no connection path is left to handle
        done: !pathsList.some((p) => p.type === 'connect' || p.type === 'resurface'),
        onClick: () => {
          const p = pathsList.find((x) => x.type === 'connect' || x.type === 'resurface')
          if (p) handlePathAction(p)
          else scrollToWidget('next-paths')
        },
      },
      {
        key: 'review',
        label: t('homeDashboard.dailyReviewCards'),
        done: dueFlashcards === 0,
        count: dueFlashcards,
        onClick: () => router.push('/revision'),
      },
    ],
    [t, inboxCount, discoveryCount, dueFlashcards, pathsList, router, handlePathAction],
  )

  const linkSuggestionPaths = useMemo(
    () =>
      pathsList
        .filter((p) => p.type === 'add-link')
        .map((p) => ({
          id: p.id,
          title: p.title,
          description: p.description,
          score: p.score,
        })),
    [pathsList],
  )

  const relTime = useCallback((d: string) => formatRelativeTime(d, t), [t])
  const shortWhen = useCallback((d: string) => formatShortWhen(d, dateLocale), [dateLocale])

  const focusCapture = useCallback(() => {
    document.getElementById('dashboard-widget-capture')?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
    })
    const ta = document.querySelector<HTMLTextAreaElement>('#dashboard-widget-capture textarea')
    ta?.focus()
  }, [prefersReducedMotion])

  const renderWidget = useCallback(
    (id: DashboardWidgetId) => {
      const wrap = (node: ReactNode) => (
        <div id={`dashboard-widget-${id}`} className="scroll-mt-6">
          {node}
        </div>
      )

      switch (id) {
        case 'next-paths':
          return wrap(
            <DashboardNextPaths
              paths={pathsList}
              loading={pathsLoading}
              enriching={pathsEnriching}
              focusNoteTitle={focusNote ? pathNoteTitle(focusNote.title, focusNote.content) : null}
              onAction={handlePathAction}
              prefersReducedMotion={!!prefersReducedMotion}
            />,
          )
        case 'daily-review':
          return wrap(<DashboardDailyReview items={dailyReviewItems} loading={briefingLoading} />)
        case 'open-loops':
          return wrap(
            <DashboardOpenLoops
              loops={openLoopsList}
              loading={pathsDetailLoading && openLoopsList.length === 0}
              onSelect={onNoteSelect}
            />,
          )
        case 'daily-note':
          return wrap(
            <DashboardDailyNoteWidget loading={briefingLoading} onOpen={() => void openDay()} />,
          )
        case 'link-suggestions':
          return wrap(
            <DashboardLinkSuggestions
              paths={linkSuggestionPaths}
              loading={pathsDetailLoading && linkSuggestionPaths.length === 0}
              onAction={(id) => {
                const p = pathsList.find((x) => x.id === id)
                if (p) handlePathAction(p)
              }}
            />,
          )
        case 'bridges':
          return wrap(
            <DashboardBridgesWidget
              suggestions={(bridgeSuggestions ?? []).map((s) => ({
                clusterAId: s.clusterAId,
                clusterBId: s.clusterBId,
                clusterAName: s.clusterAName,
                clusterBName: s.clusterBName,
                suggestedTitle: s.suggestedTitle,
                justification: s.justification,
              }))}
              loading={briefingLoading}
              actingKey={actingBridgeSuggestionKey}
              onCreate={handleCreateBridgeSuggestion}
              onDismiss={(s) =>
                handleDismissBridgeSuggestion(
                  bridgeSuggestions.find(
                    (b) => b.clusterAId === s.clusterAId && b.clusterBId === s.clusterBId,
                  )!,
                )
              }
            />,
          )
        case 'flashcards-progress':
          return wrap(
            <DashboardFlashcardsProgressWidget
              retentionRate={flashcardStats?.retentionRate ?? 0}
              streak={flashcardStats?.streak ?? 0}
              totalCards={flashcardStats?.totalCards ?? 0}
              dueCount={dueFlashcards}
              loading={!flashcardStats || briefingLoading}
              lastDays={flashcardStats?.lastDays}
              onOpen={() => router.push('/revision')}
            />,
          )
        case 'resume':
          return wrap(
            <DashboardResumeHero
              notes={resumeNotes}
              loading={briefingLoading}
              onSelect={onNoteSelect}
              onCaptureFocus={focusCapture}
              onShowExample={showExample}
              onImport={() => router.push('/settings/data')}
              exampleLoading={addingExample}
              formatRelativeTime={relTime}
              prefersReducedMotion={!!prefersReducedMotion}
            />,
          )
        case 'intelligence':
          return wrap(
            <IntelligenceHub
              loading={briefingLoading}
              aiActive={aiActive}
              hasAiConsent={hasAiConsent}
              providerReady={aiStatus?.providerReady ?? false}
              memoryEchoEnabled={aiStatus?.memoryEchoEnabled ?? true}
              insights={insights}
              bridgeNotes={topBridgeNotes}
              bridgeSuggestions={bridgeSuggestions}
              agentActions={agentActions}
              onNoteSelect={(nid) => onNoteSelect(nid, null)}
              onRefreshEcho={handleRefreshEcho}
              onEnableAi={handleEnableAi}
              echoRefreshing={echoRefreshing}
              onDismissInsight={handleDismissInsight}
              onDismissBridgeSuggestion={handleDismissBridgeSuggestion}
              onCreateBridgeSuggestion={handleCreateBridgeSuggestion}
              onOpenInsightNote={handleOpenFromInsight}
              dismissingInsightId={dismissingInsightId}
              actingBridgeSuggestionKey={actingBridgeSuggestionKey}
              prefersReducedMotion={!!prefersReducedMotion}
              excludeBridgeSuggestionKeys={pathBridgeKeys}
            />,
          )
        case 'reminders':
          return wrap(
            <DashboardRemindersWidget
              reminders={reminders}
              loading={briefingLoading}
              onSelect={onNoteSelect}
              onSeeAll={() => router.push('/home?reminders=1&forceList=1')}
              formatWhen={shortWhen}
              isToday={(d) => isSameDay(new Date(d), new Date())}
            />,
          )
        case 'mind-map':
          return wrap(
            <DashboardMindOrbit
              clusters={mindMap?.clusters ?? []}
              bridgeNotes={mindMap?.bridgeNotes ?? []}
              loading={mindMapLoading}
              onOpenInsights={() => router.push('/insights')}
              onOpenCluster={(clusterId) => router.push(`/insights?cluster=${clusterId}`)}
              onNoteSelect={(nid) => onNoteSelect(nid, null)}
              prefersReducedMotion={!!prefersReducedMotion}
            />,
          )
        case 'agents':
          return wrap(
            <DashboardAgentCarousel
              suggestions={agentSuggestions}
              loading={briefingLoading}
              actingId={actingSuggestionId}
              formatFrequency={formatAgentFrequency}
              onAccept={handleAcceptSuggestion}
              onDismiss={handleDismissSuggestion}
              createdAgent={createdAgent}
              onOpenCreated={() =>
                router.push(createdAgent?.id ? `/agents?id=${createdAgent.id}` : '/agents')
              }
              onClearCreated={() => setCreatedAgent(null)}
              prefersReducedMotion={!!prefersReducedMotion}
            />,
          )
        case 'sentiment':
          return wrap(
            <SentimentWhenShown onShown={requestSentiment}>
              <DashboardSentimentChip
                available={!!sentiment?.available}
                loading={sentimentLoading}
                dominantEmotion={sentiment?.dominantEmotion}
                summary={sentiment?.summary}
                emotions={sentiment?.emotions}
                emotionMeta={EMOTION_META}
                relatedNotes={sentiment?.relatedNotes}
                onSelectNote={onNoteSelect}
              />
            </SentimentWhenShown>,
          )
        case 'inbox':
          return wrap(
            <DashboardInboxWidget
              count={inboxCount}
              notes={data?.inboxPreview ?? []}
              loading={briefingLoading}
              onOpen={() => router.push('/home?forceList=1')}
              onSelect={onNoteSelect}
              formatRelativeTime={relTime}
              formatWhen={shortWhen}
              onOrganize={
                aiStatus?.providerReady === false ? undefined : () => setOrganizeOpen(true)
              }
            />,
          )
        case 'revision':
          return wrap(
            <DashboardRevisionWidget
              dueCount={dueFlashcards}
              loading={briefingLoading}
              onOpen={() => router.push('/revision')}
            />,
          )
        case 'stats':
          return wrap(
            <DashboardStatsWidget
              clusterCount={themeCount}
              bridgeCount={mindMap?.bridgeNotes.length ?? 0}
              noteCount={mindMap?.totalNotes ?? 0}
              loading={mindMapLoading}
              onOpen={() => router.push('/insights')}
            />,
          )
        case 'agent-activity':
          return wrap(
            <DashboardAgentActivityWidget
              actions={agentActions}
              loading={briefingLoading}
              onOpen={() => router.push('/agents')}
            />,
          )
        case 'gmail':
          return wrap(
            <DashboardGmailWidget
              connected={!!gmail?.connected}
              recentCaptures={gmail?.recentCaptures ?? 0}
              loading={briefingLoading}
              onOpen={() => router.push('/settings/integrations')}
            />,
          )
        case 'activity':
          return wrap(<DashboardActivityWidget data={writingActivity} loading={briefingLoading} />)
        case 'pinned':
          return wrap(
            <DashboardPinnedWidget
              notes={pinnedNotes}
              loading={briefingLoading}
              onSelect={onNoteSelect}
              formatRelativeTime={relTime}
            />,
          )
        default:
          return null
      }
    },
    [
      t,
      resumeNotes,
      briefingLoading,
      pathsLoading,
      pathsEnriching,
      sentimentLoading,
      onNoteSelect,
      relTime,
      prefersReducedMotion,
      mindMapLoading,
      aiActive,
      hasAiConsent,
      aiStatus,
      insights,
      topBridgeNotes,
      bridgeSuggestions,
      agentActions,
      handleRefreshEcho,
      handleEnableAi,
      echoRefreshing,
      handleDismissInsight,
      handleDismissBridgeSuggestion,
      handleCreateBridgeSuggestion,
      handleOpenFromInsight,
      dismissingInsightId,
      actingBridgeSuggestionKey,
      pathBridgeKeys,
      reminders,
      gmail,
      dateLocale,
      router,
      mindMap,
      agentSuggestions,
      actingSuggestionId,
      createdAgent,
      formatAgentFrequency,
      handleAcceptSuggestion,
      handleDismissSuggestion,
      sentiment,
      pinnedNotes,
      writingActivity,
      themeCount,
      pathsList,
      openLoopsList,
      handlePathAction,
      dailyReviewItems,
      linkSuggestionPaths,
      openDay,
      flashcardStats,
      focusNote,
      requestSentiment,
      focusCapture,
      data,
      inboxCount,
      dueFlashcards,
      pathsDetailLoading,
      shortWhen,
    ],
  )

  // ── Briefing layout: three fixed floors, then the modules chosen in "Customise" ──
  const {
    layout,
    loaded: layoutLoaded,
    isVisible,
    toggle,
    hide,
    move,
    resize,
    sizeOf,
    reset,
  } = dashboardLayout
  // Edit mode: opened by "Customise", closed by "Done". Outside it, nothing moves.
  const [editingLayout, setEditingLayout] = useState(false)
  const isWidgetEmpty = (id: DashboardWidgetId) => {
    if (briefingLoading) return false
    if (id === 'revision') return dueFlashcards === 0
    return false
  }
  // The AI modules wait for the AI consent: until then, one invitation stands in for all of them.
  const aiAllowed = hasAiConsent
  const isDemo = session?.user?.demoExpiresAt !== undefined
  const extras = layout.widgets
    .filter((w) => w.visible && !FIXED_DASHBOARD_WIDGET_IDS.has(w.id))
    .sort((a, b) => a.order - b.order)
    .map((w) => w.id)
  const show = (id: DashboardWidgetId) =>
    isVisible(id) && !isWidgetEmpty(id) && (aiAllowed || !AI_DASHBOARD_WIDGET_IDS.has(id))
  const shownExtras = extras.filter(show)

  /** "Customise": turning on an AI module first asks for the AI consent. */
  const toggleWidget = useCallback(
    async (id: DashboardWidgetId) => {
      if (!isVisible(id) && AI_DASHBOARD_WIDGET_IDS.has(id) && !hasAiConsent) {
        const ok = await requestAiConsent()
        if (!ok) return
      }
      toggle(id)
    },
    [isVisible, hasAiConsent, requestAiConsent, toggle],
  )

  /** The AI invitation: once the consent is given, what the AI found shows up right away. */
  const acceptAiFromInvite = useCallback(async () => {
    const ok = await requestAiConsent()
    if (!ok) return
    if (!isVisible('intelligence')) toggle('intelligence')
    await reloadBriefingAndPaths()
  }, [requestAiConsent, isVisible, toggle, reloadBriefingAndPaths])

  const captureExpanded = captureFocused || captureText.length > 0

  // ── Morning summary: composed from loaded data only, never an AI call ──
  const untitled = t('homeDashboard.untitled')
  const summaryInput = useMemo<MorningSummaryInput>(() => {
    const bridge = (mindMap?.bridgeNotes ?? []).find(
      (b) => b.note && (b.clusterNames?.length ?? 0) >= 2,
    )
    const insight = insights.find((i) => !i.viewed)
    const next = reminders[0]
    return {
      meeting:
        meeting.status === 'ready'
          ? {
              title: meeting.event.summary,
              start: meeting.event.start,
              notesCount: meeting.notes?.length ?? null,
              firstNote: meeting.notes?.[0]?.title || null,
            }
          : null,
      reminder: next ? { title: next.title || untitled, reminder: next.reminder } : null,
      inboxCount,
      dueFlashcards,
      bridge:
        bridge?.note && bridge.clusterNames
          ? {
              title: bridge.note.title || untitled,
              a: bridge.clusterNames[0],
              b: bridge.clusterNames[1],
            }
          : null,
      insight: insight
        ? {
            a: pathNoteTitle(insight.note1.title, insight.note1Excerpt) || untitled,
            b: pathNoteTitle(insight.note2.title, insight.note2Excerpt) || untitled,
          }
        : null,
    }
  }, [meeting, reminders, inboxCount, dueFlashcards, mindMap?.bridgeNotes, insights, untitled])

  const prepareMeeting = useCallback(() => {
    if (meeting.status !== 'ready') return
    const first = meeting.notes?.[0]
    if (first) {
      onNoteSelect(first.id, first.notebookId)
      return
    }
    const q = meeting.words.slice(0, 2).join(' ') || meeting.event.summary
    router.push(`/home?forceList=1&search=${encodeURIComponent(q)}`)
  }, [meeting, onNoteSelect, router])

  const nextReminder = reminders[0] ?? null
  const firstName = firstNameOf(session?.user?.name)

  return (
    <div className="h-full w-full overflow-y-auto bg-background custom-scrollbar">
      <ViewFrame width="wide" className={cn(VIEW_TOP_CLASS, 'pb-24')}>
        {briefingError && !data && (
          <div
            role="alert"
            className="mb-6 flex flex-col gap-3 rounded-xl border border-destructive/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm text-foreground">{t('homeDashboard.briefingLoadError')}</p>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => {
                void reloadBriefingAndPaths()
              }}
            >
              {t('homeDashboard.briefingRetry')}
            </Button>
          </div>
        )}

        {/* ── Header: date, greeting, the summary of the day, its figures ── */}
        <header className="flex flex-col gap-2.5 sm:gap-[18px]">
          <div className="flex min-h-8 items-center justify-between gap-4">
            <DashboardDateLine />
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                disabled={openingDay}
                title={t('journal.todayHint')}
                onClick={() => void openDay()}
                className="h-8 rounded-full border border-border px-3 text-body-ink hover:bg-surface-subtle hover:text-foreground"
              >
                <NotebookPen className="size-3.5" aria-hidden />
                {t('journal.today')}
              </Button>
              {layoutLoaded && (
                <DashboardCustomizeMenu
                  layout={layout}
                  onToggle={(id) => {
                    void toggleWidget(id)
                  }}
                  onReset={reset}
                  onOpen={() => setEditingLayout(true)}
                />
              )}
            </div>
          </div>

          <DashboardGreeting firstName={firstName} />

          <DashboardMorningSummary
            input={summaryInput}
            loading={(briefingLoading && !briefingError) || meeting.status === 'loading'}
            onOpenMeeting={meeting.status === 'ready' ? prepareMeeting : undefined}
          />

          <div className="pt-3 empty:hidden sm:pt-1.5">
            <DashboardActionStrip
              inboxCount={inboxCount}
              dueFlashcards={dueFlashcards}
              discoveryCount={linksCount}
              themeCount={themeCount}
              inboxPulse={inboxPulse}
              loading={briefingLoading && !briefingError}
              onInbox={() => router.push('/home?forceList=1')}
              onReview={() => router.push('/revision')}
              onDiscoveries={() =>
                show('intelligence') ? scrollToWidget('intelligence') : router.push('/insights')
              }
              onThemes={() => router.push('/insights')}
              prefersReducedMotion={!!prefersReducedMotion}
            />
          </div>
        </header>

        {/* ── Floor 1 (end): the next meeting, or else the next reminder ── */}
        {meeting.status === 'ready' ? (
          <div className="mt-8 min-w-0">
            <DashboardMeetingCard
              event={meeting.event}
              notes={meeting.notes}
              onPrepare={prepareMeeting}
              onSelectNote={onNoteSelect}
            />
          </div>
        ) : meeting.status === 'none' && nextReminder && !briefingLoading ? (
          <div className="mt-8 min-w-0">
            <DashboardNextReminderCard
              reminder={{ ...nextReminder, title: nextReminder.title || untitled }}
              onOpen={() => onNoteSelect(nextReminder.id, nextReminder.notebookId)}
            />
          </div>
        ) : null}

        {/* ── Quick capture: one white bar, "Save" in the accent colour ── */}
        <div id="dashboard-widget-capture" className="mt-8 scroll-mt-6 sm:mt-10">
          <div
            className={cn(
              'flex min-h-[54px] items-center gap-3 rounded-[14px] border bg-card py-2 pe-2 ps-4 shadow-warm transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none sm:ps-[18px]',
              captureError ? 'border-destructive/60' : 'border-border focus-within:border-input/60',
              'focus-within:ring-[3px] focus-within:ring-ring/15',
            )}
          >
            <PenLine
              size={18}
              strokeWidth={1.75}
              className="shrink-0 text-muted-foreground"
              aria-hidden
            />
            <label htmlFor="dashboard-capture-input" className="sr-only">
              {t('homeDashboard.quickCapture')}
            </label>
            <textarea
              id="dashboard-capture-input"
              value={captureText}
              onChange={(e) => {
                setCaptureText(e.target.value)
                if (captureError) setCaptureError(false)
              }}
              onKeyDown={handleCaptureKeyDown}
              onFocus={() => setCaptureFocused(true)}
              onBlur={() => setCaptureFocused(false)}
              placeholder={
                narrow ? t('todayView.capturePlaceholder') : t('todayView.captureInvite')
              }
              rows={1}
              dir="auto"
              readOnly={capturing}
              aria-busy={capturing}
              aria-invalid={captureError}
              aria-describedby="dashboard-capture-status dashboard-capture-hint"
              className="block max-h-40 min-h-[22px] min-w-0 flex-1 resize-none bg-transparent py-1.5 text-[15px] leading-[22px] text-foreground outline-none [field-sizing:content] placeholder:text-muted-foreground read-only:opacity-70"
            />
            <Button
              type="button"
              onClick={() => {
                if (captureText.trim()) void handleCapture()
                else document.getElementById('dashboard-capture-input')?.focus()
              }}
              aria-disabled={!captureText.trim() || capturing}
              aria-busy={capturing}
              className="h-[38px] shrink-0 self-end rounded-[10px] px-4"
            >
              {capturing ? <Loader2 className="animate-spin" /> : null}
              {t('todayView.captureSubmit')}
            </Button>
          </div>
          <div className="mt-1.5 flex min-h-5 items-center justify-between gap-3 px-0.5 text-xs">
            <p
              id="dashboard-capture-hint"
              className={cn(
                'text-muted-foreground transition-opacity duration-150 motion-reduce:transition-none',
                captureExpanded ? 'opacity-100' : 'opacity-0',
              )}
            >
              {t('todayView.captureHint')}
            </p>
            <p
              id="dashboard-capture-status"
              role="status"
              aria-live="polite"
              className={cn(
                captureError ? 'text-destructive' : capturing ? 'text-muted-foreground' : 'sr-only',
              )}
            >
              {captureError
                ? t('homeDashboard.captureError')
                : capturing
                  ? t('homeDashboard.captureSending')
                  : ''}
            </p>
          </div>
        </div>

        {/* ── Ask your notes: opens the assistant with the question filled in; nothing is sent without a click ── */}
        <form
          className="mt-2 flex h-11 items-center gap-3 rounded-[12px] border border-dashed border-ai/30 bg-ai-soft/40 pe-1.5 ps-4 transition-colors duration-150 focus-within:border-ai/50 focus-within:bg-ai-soft/70"
          onSubmit={(e) => {
            e.preventDefault()
            const q = askText.trim()
            openAssistant(q || undefined)
            setAskText('')
          }}
        >
          <Sparkles size={16} className="shrink-0 text-ai" aria-hidden />
          <label htmlFor="dashboard-ask-input" className="sr-only">
            {t('todayView.askLabel')}
          </label>
          <input
            id="dashboard-ask-input"
            value={askText}
            onChange={(e) => setAskText(e.target.value)}
            placeholder={narrow ? t('todayView.askLabel') : t('todayView.askPlaceholder')}
            dir="auto"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted-foreground"
          />
          <Button type="submit" variant="ai" size="sm" className="h-8 shrink-0">
            {t('todayView.askSubmit')}
          </Button>
        </form>

        {/* ── Floor 2: what waits in the inbox (where a capture lands). Floor 3: pick up where you left off ── */}
        <div className="mt-10 flex flex-col gap-10 sm:mt-12 sm:gap-12">
          <div className="min-w-0">{renderWidget('inbox')}</div>
          <div className="min-w-0">{renderWidget('resume')}</div>
        </div>

        {/* ── Until the AI consent is given: one invitation, no empty AI modules ── */}
        {!aiAllowed && (
          <section
            aria-labelledby="dashboard-ai-invite"
            className="mt-12 flex flex-col gap-3 rounded-2xl border border-border bg-surface-subtle px-5 py-4 sm:flex-row sm:items-center sm:gap-5"
          >
            <Sparkles size={18} className="shrink-0 text-ai max-sm:hidden" aria-hidden />
            <p
              id="dashboard-ai-invite"
              className="min-w-0 flex-1 text-sm leading-relaxed text-body-ink"
            >
              {isDemo ? t('demo.noAi') : t('homeDashboard.aiInvite.text')}
            </p>
            {!isDemo && (
              <Button
                variant="ai"
                size="sm"
                className="h-8 shrink-0 self-start px-3 sm:self-center"
                onClick={() => {
                  void acceptAiFromInvite()
                }}
              >
                {t('homeDashboard.aiInvite.cta')}
              </Button>
            )}
          </section>
        )}

        {/* ── Modules chosen in "Customise" (none by default): a grid of cards ── */}
        {layoutLoaded && (shownExtras.length > 0 || editingLayout) && (
          <section className="mt-14" aria-label={t('todayView.sideLabel')}>
            {editingLayout && (
              <div className="sticky top-0 z-20 mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-dashed border-foreground/30 bg-background/95 px-3 py-2 backdrop-blur-sm">
                <p className="min-w-0 flex-1 basis-60 text-[13px] leading-snug text-body-ink">
                  <span className="max-md:hidden">{t('homeDashboard.layoutEdit.hint')}</span>
                  <span className="md:hidden">{t('homeDashboard.layoutEdit.hintMobile')}</span>
                </p>
                <Button
                  size="sm"
                  className="h-11 shrink-0 rounded-full px-5 md:h-8"
                  onClick={() => setEditingLayout(false)}
                >
                  {t('homeDashboard.layoutEdit.done')}
                </Button>
              </div>
            )}
            <DashboardWidgetBoard
              ids={shownExtras}
              sizeOf={sizeOf}
              editing={editingLayout}
              renderWidget={renderWidget}
              onReorder={move}
              onResize={resize}
              onHide={hide}
            />
          </section>
        )}
      </ViewFrame>

      {organizeOpen && (
        <BatchOrganizationDialog
          open={organizeOpen}
          onOpenChange={setOrganizeOpen}
          onNotesMoved={() => {
            void reloadBriefingAndPaths()
          }}
        />
      )}
    </div>
  )
}
