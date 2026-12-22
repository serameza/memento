'use client'

import { VIEW_FRAME_CLASS, VIEW_TOP_CLASS } from '@/components/view-header'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Loader2, Check, Trash2, Pencil, X } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useLanguage } from '@/lib/i18n'
import { useNotebooks } from '@/context/notebooks-context'
import { cn } from '@/lib/utils'
import { RevisionHeatmap } from './revision-heatmap'
import { RetentionCurve } from './retention-curve'
import { RevisionSession } from './revision-session'
import { RevisionNotePicker } from './revision-note-picker'
import {
  buildSessionQueue,
  deckHue,
  formatInDays,
  type DeckSummary,
  type FlashcardItem,
  type ReviewMode,
  type SessionGrade,
  type StatsResponse,
} from './revision-shared'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { GeneratedCover, NotebookTile } from '@/components/generated-cover'
import { localeForLanguage } from '@/components/dashboard-today-format'
import { segmentedTrackClass, segmentClass } from '@/components/view-header'

const TYPE_LABEL: Record<string, string> = {
  qa: 'Q&A',
  cloze: 'Cloze',
  concept: 'Concept',
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Inline card editor inside the expanded deck list */
function CardEditRow({
  card,
  onSaved,
  onDeleted,
}: {
  card: FlashcardItem
  onSaved: (id: string, front: string, back: string) => void
  onDeleted: (id: string) => void
}) {
  const { t } = useLanguage()
  const [editing, setEditing] = useState(false)
  const [front, setFront] = useState(card.front)
  const [back, setBack] = useState(card.back)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch(`/api/flashcards/${card.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ front: front.trim(), back: back.trim() }),
      })
      if (!res.ok) throw new Error()
      onSaved(card.id, front.trim(), back.trim())
      setEditing(false)
      toast.success(t('flashcards.cardSaved'))
    } catch {
      toast.error(t('flashcards.deleteFailed'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      const res = await fetch(`/api/flashcards/${card.id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error()
      onDeleted(card.id)
      toast.success(t('flashcards.cardDeleted'))
    } catch {
      toast.error(t('flashcards.deleteFailed'))
    } finally {
      setDeleting(false)
      setConfirmDelete(false)
    }
  }

  if (editing) {
    return (
      <li className="space-y-2 py-3">
        <input
          value={front}
          onChange={(e) => setFront(e.target.value)}
          className="h-8 w-full rounded-md border border-input bg-transparent px-2.5 text-[13px] font-medium text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20"
          placeholder={t('flashcards.frontPlaceholder')}
          aria-label={t('flashcards.front')}
          autoFocus
        />
        <textarea
          value={back}
          onChange={(e) => setBack(e.target.value)}
          rows={2}
          className="w-full resize-none rounded-md border border-input bg-transparent px-2.5 py-1.5 text-[13px] text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20"
          placeholder={t('flashcards.backPlaceholder')}
          aria-label={t('flashcards.back')}
        />
        <div className="flex gap-1.5">
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={saving || !front.trim() || !back.trim()}
          >
            {saving ? (
              <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />
            ) : (
              <Check size={14} />
            )}
            {t('general.save')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setEditing(false)
              setFront(card.front)
              setBack(card.back)
            }}
          >
            {t('general.cancel')}
          </Button>
        </div>
      </li>
    )
  }

  return (
    <li className="group/card flex items-start gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[13px] font-medium leading-snug text-foreground">
          {card.front}
        </p>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{card.back}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {card.due && (
          <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-foreground">
            {t('flashcards.dueBadge')}
          </span>
        )}
        {card.mastered && (
          <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-success">
            {t('flashcards.masteredBadge')}
          </span>
        )}
        <span className="font-mono text-xs text-faint-foreground">
          {TYPE_LABEL[card.type] ?? card.type}
        </span>
        {confirmDelete ? (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="destructive"
              size="xs"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? (
                <Loader2 size={12} className="animate-spin motion-reduce:animate-none" />
              ) : null}
              {t('general.confirm')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setConfirmDelete(false)}
              aria-label={t('general.cancel')}
              title={t('general.cancel')}
            >
              <X size={14} />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-0.5 transition-opacity duration-150 md:opacity-0 md:group-hover/card:opacity-100 md:group-focus-within/card:opacity-100 motion-reduce:transition-none">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setEditing(true)}
              aria-label={t('flashcards.editCard')}
              title={t('flashcards.editCard')}
            >
              <Pencil size={14} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setConfirmDelete(true)}
              aria-label={t('flashcards.deleteCard')}
              title={t('flashcards.deleteCard')}
              className="hover:text-destructive"
            >
              <Trash2 size={14} />
            </Button>
          </div>
        )}
      </div>
    </li>
  )
}

const SLOT = '\u0001'

/** Replaces the {name} slot of a translated sentence with a highlighted node. */
function withSlot(text: string, node: ReactNode): ReactNode {
  const [before, after = ''] = text.split(SLOT)
  return (
    <>
      {before}
      {node}
      {after}
    </>
  )
}

function DeckCard({
  deck,
  hueSolid,
  cover,
  expanded,
  loadingDetails,
  confirmingDelete,
  deleting,
  starting,
  onToggle,
  onReview,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: {
  deck: DeckSummary
  hueSolid: string
  cover: ReactNode
  expanded: boolean
  loadingDetails: boolean
  confirmingDelete: boolean
  deleting: boolean
  starting: boolean
  onToggle: () => void
  onReview: () => void
  onAskDelete: () => void
  onCancelDelete: () => void
  onDelete: () => void
}) {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)
  const num = (n: number) => n.toLocaleString(locale)
  const mastery = deck.totalCards > 0 ? deck.masteredCount / deck.totalCards : 0
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(mastery)
  const nextDays = deck.nextReviewAt
    ? Math.ceil((new Date(deck.nextReviewAt).getTime() - Date.now()) / DAY_MS)
    : null

  return (
    <article
      className={cn(
        'group/deck flex min-w-0 flex-col overflow-hidden rounded-[16px] border bg-card transition-shadow duration-150 ease-out hover:shadow-warm focus-within:shadow-warm motion-reduce:transition-none',
        expanded ? 'border-foreground/25 shadow-warm' : 'border-border',
      )}
    >
      <div className="relative h-[112px] shrink-0">
        {cover}
        <span
          className={cn(
            'absolute end-3 top-3 rounded-full bg-card px-2.5 py-0.5 text-xs font-medium tabular-nums shadow-[0_1px_2px_rgb(0_0_0/0.08)]',
            deck.dueCount > 0 ? 'text-foreground' : 'text-success',
          )}
        >
          {deck.dueCount > 0
            ? t('flashcards.dueCount', { count: num(deck.dueCount) })
            : t('flashcards.upToDate')}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 px-[18px] pb-4 pt-3.5">
        <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs text-muted-foreground tabular-nums">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-[3px]"
            style={{ background: hueSolid }}
          />
          {deck.notebookName && deck.notebookName !== deck.name ? (
            <>
              <bdi className="truncate">{deck.notebookName}</bdi>
              <span aria-hidden>·</span>
            </>
          ) : null}
          <span className="shrink-0">
            {t(
              deck.totalCards === 1 ? 'appViews.revision.cardsOne' : 'appViews.revision.cardsOther',
              { count: num(deck.totalCards) },
            )}
          </span>
        </span>
        <h3
          dir="auto"
          className="line-clamp-2 break-words text-start font-serif text-[23px] font-normal leading-[1.15] tracking-[-0.01em] text-foreground"
        >
          {deck.name}
        </h3>
        {deck.totalCards > 0 ? (
          <div className="mt-auto flex items-center gap-3 pt-1">
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span
                className="block h-full rounded-full"
                style={{ width: `${mastery * 100}%`, background: hueSolid }}
              />
            </span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {t('appViews.revision.masteredPercent', { percent })}
            </span>
          </div>
        ) : null}
        {deck.dueCount === 0 && nextDays !== null && nextDays > 0 ? (
          <span className="text-xs text-muted-foreground">
            {t('appViews.revision.nextCard', { when: formatInDays(nextDays, locale, 'long') })}
          </span>
        ) : null}
        <div className="mt-2 flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onReview}
            disabled={deck.totalCards === 0 || starting}
            className="rounded-full px-3"
          >
            {starting ? (
              <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />
            ) : null}
            {t('flashcards.review')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onToggle}
            aria-expanded={expanded}
            className="rounded-full px-3 text-muted-foreground"
          >
            {loadingDetails ? (
              <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />
            ) : null}
            {expanded ? t('appViews.revision.hideCards') : t('appViews.revision.showCards')}
          </Button>
          <span className="flex-1" />
          {confirmingDelete ? (
            <span className="flex items-center gap-1">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={onDelete}
                disabled={deleting}
                className="rounded-full"
              >
                {deleting ? (
                  <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />
                ) : null}
                {t('appViews.revision.deleteDeck')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onCancelDelete}
                aria-label={t('general.cancel')}
                title={t('general.cancel')}
              >
                <X size={14} />
              </Button>
            </span>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onAskDelete}
              aria-label={t('appViews.revision.deleteDeck')}
              title={t('appViews.revision.deleteDeck')}
              className="text-muted-foreground transition-opacity duration-150 hover:text-destructive md:opacity-0 md:group-hover/deck:opacity-100 md:group-focus-within/deck:opacity-100 motion-reduce:transition-none"
            >
              <Trash2 size={14} />
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}

export function RevisionView() {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)
  const num = useCallback((n: number) => n.toLocaleString(locale), [locale])
  const { notebooks } = useNotebooks()
  const searchParams = useSearchParams()
  const initialDeckId = searchParams.get('deckId')

  const [decks, setDecks] = useState<DeckSummary[]>([])
  const [loadingDecks, setLoadingDecks] = useState(true)
  const [stats, setStats] = useState<StatsResponse | null>(null)
  const [loadingStats, setLoadingStats] = useState(true)

  const [activeDeckId, setActiveDeckId] = useState<string | null>(null)
  const [deckCards, setDeckCards] = useState<FlashcardItem[]>([])
  const [deckStats, setDeckStats] = useState({ total: 0, due: 0, mastered: 0 })
  const [startingDeckId, setStartingDeckId] = useState<string | null>(null)

  const [reviewMode, setReviewMode] = useState<ReviewMode>('due')

  const [isSessionActive, setIsSessionActive] = useState(false)
  const [isSessionFinished, setIsSessionFinished] = useState(false)
  const [sessionCards, setSessionCards] = useState<FlashcardItem[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [sessionGrades, setSessionGrades] = useState<Record<string, SessionGrade>>({})
  const [reviewing, setReviewing] = useState(false)
  const [highlightedGrade, setHighlightedGrade] = useState<SessionGrade | null>(null)

  const [sessionDurationSeconds, setSessionDurationSeconds] = useState(0)
  const sessionTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const [deletingDeckId, setDeletingDeckId] = useState<string | null>(null)
  const [confirmDeleteDeckId, setConfirmDeleteDeckId] = useState<string | null>(null)

  const initialSessionBootstrappedRef = useRef<string | null>(null)
  const detailsRef = useRef<HTMLElement | null>(null)

  const [expandedDeckId, setExpandedDeckId] = useState<string | null>(null)
  const [loadingExpandedDeckId, setLoadingExpandedDeckId] = useState<string | null>(null)

  const loadDecks = useCallback(async () => {
    try {
      const res = await fetch('/api/flashcards/decks')
      const data = await res.json()
      // Decks with due cards first, then the order of the API (recently modified).
      if (res.ok)
        setDecks(
          [...(data.decks || [])].sort((x: DeckSummary, y: DeckSummary) => y.dueCount - x.dueCount),
        )
    } finally {
      setLoadingDecks(false)
    }
  }, [])

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch('/api/flashcards/stats')
      const data = await res.json()
      if (res.ok) setStats(data)
    } finally {
      setLoadingStats(false)
    }
  }, [])

  /** Loads a deck's cards; null (with a toast) on failure. */
  const fetchDeck = useCallback(
    async (deckId: string) => {
      try {
        const res = await fetch(`/api/flashcards/decks/${deckId}`)
        const data = await res.json()
        if (!res.ok) {
          toast.error(
            data.errorKey ? t(data.errorKey) : data.error || t('flashcards.loadDeckFailed'),
          )
          return null
        }
        return {
          cards: (data.deck?.cards || []) as FlashcardItem[],
          stats: (data.stats || { total: 0, due: 0, mastered: 0 }) as {
            total: number
            due: number
            mastered: number
          },
        }
      } catch {
        toast.error(t('flashcards.loadDeckFailed'))
        return null
      }
    },
    [t],
  )

  useEffect(() => {
    loadDecks()
    loadStats()
  }, [loadDecks, loadStats])

  const startTimer = useCallback(() => {
    const start = Date.now()
    setSessionDurationSeconds(0)
    if (sessionTimerRef.current) clearInterval(sessionTimerRef.current)
    sessionTimerRef.current = setInterval(() => {
      setSessionDurationSeconds(Math.floor((Date.now() - start) / 1000))
    }, 1000)
  }, [])

  const stopTimer = useCallback(() => {
    if (sessionTimerRef.current) {
      clearInterval(sessionTimerRef.current)
      sessionTimerRef.current = null
    }
  }, [])

  useEffect(() => () => stopTimer(), [stopTimer])

  const startSession = useCallback(
    (deckId: string, cardsInput: FlashcardItem[], mode: ReviewMode) => {
      const queue = buildSessionQueue(cardsInput, mode === 'due')
      setSessionCards(queue)
      setCurrentIndex(0)
      setIsFlipped(false)
      setSessionGrades({})
      setHighlightedGrade(null)
      setActiveDeckId(deckId)
      setIsSessionActive(true)
      // "Due" mode without a due card: the session opens on the "up to date" state.
      setIsSessionFinished(queue.length === 0)
      if (queue.length > 0) startTimer()
      else stopTimer()
    },
    [startTimer, stopTimer],
  )

  /** Fetches a deck and opens its session. */
  const openDeckSession = useCallback(
    async (deckId: string, mode: ReviewMode) => {
      setStartingDeckId(deckId)
      try {
        const data = await fetchDeck(deckId)
        if (!data) return
        setDeckCards(data.cards)
        setDeckStats(data.stats)
        startSession(deckId, data.cards, mode)
      } finally {
        setStartingDeckId(null)
      }
    },
    [fetchDeck, startSession],
  )

  const toggleDeckDetails = useCallback(
    async (deckId: string) => {
      if (expandedDeckId === deckId) {
        setExpandedDeckId(null)
        return
      }
      setExpandedDeckId(deckId)
      setLoadingExpandedDeckId(deckId)
      const data = await fetchDeck(deckId)
      setLoadingExpandedDeckId(null)
      if (!data) {
        setExpandedDeckId(null)
        return
      }
      setActiveDeckId(deckId)
      setDeckCards(data.cards)
      setDeckStats(data.stats)
      window.requestAnimationFrame(() => {
        detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      })
    },
    [expandedDeckId, fetchDeck],
  )

  useEffect(() => {
    if (!initialDeckId) return
    if (initialSessionBootstrappedRef.current === initialDeckId) return
    initialSessionBootstrappedRef.current = initialDeckId
    void openDeckSession(initialDeckId, 'due')
  }, [initialDeckId, openDeckSession])

  const activeDeck = useMemo(() => decks.find((d) => d.id === activeDeckId), [decks, activeDeckId])
  const expandedDeck = useMemo(
    () => decks.find((d) => d.id === expandedDeckId),
    [decks, expandedDeckId],
  )

  const handleEvaluate = async (grade: SessionGrade) => {
    const card = sessionCards[currentIndex]
    if (!card || reviewing || highlightedGrade) return

    setHighlightedGrade(grade)
    setReviewing(true)
    setSessionGrades((prev) => ({ ...prev, [card.id]: grade }))

    const feedbackDelay = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 650)
    })

    try {
      const [res] = await Promise.all([
        fetch(`/api/flashcards/${card.id}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ grade }),
        }),
        feedbackDelay,
      ])
      if (!res.ok) throw new Error()
      const data = await res.json().catch(() => null)
      // Keep the SM-2 state current: going back to the card shows the right intervals.
      if (data?.card) {
        setSessionCards((prev) =>
          prev.map((c) =>
            c.id === card.id
              ? {
                  ...c,
                  interval: data.card.interval,
                  easinessFactor: data.card.easinessFactor,
                  due: false,
                }
              : c,
          ),
        )
      }
    } catch {
      toast.error(t('flashcards.reviewFailed'))
    } finally {
      setReviewing(false)
    }

    if (currentIndex < sessionCards.length - 1) {
      setCurrentIndex((i) => i + 1)
      setIsFlipped(false)
      setHighlightedGrade(null)
    } else {
      stopTimer()
      setIsSessionFinished(true)
      setHighlightedGrade(null)
      void loadDecks()
      void loadStats()
    }
  }

  const exitSession = () => {
    stopTimer()
    setIsSessionActive(false)
    setIsSessionFinished(false)
    void loadDecks()
    void loadStats()
    if (expandedDeckId && expandedDeckId === activeDeckId) {
      void fetchDeck(expandedDeckId).then((data) => {
        if (!data) return
        setDeckCards(data.cards)
        setDeckStats(data.stats)
      })
    }
  }

  const handleDeleteDeck = async (deckId: string) => {
    setDeletingDeckId(deckId)
    try {
      const res = await fetch(`/api/flashcards/decks/${deckId}`, { method: 'DELETE' })
      if (!res.ok) throw new Error()
      setDecks((prev) => prev.filter((d) => d.id !== deckId))
      if (activeDeckId === deckId) {
        setActiveDeckId(null)
        setDeckCards([])
      }
      if (expandedDeckId === deckId) setExpandedDeckId(null)
      toast.success(t('flashcards.deckDeleted'))
      void loadStats()
    } catch {
      toast.error(t('flashcards.deleteFailed'))
    } finally {
      setDeletingDeckId(null)
      setConfirmDeleteDeckId(null)
    }
  }

  const handleCardSaved = useCallback((id: string, front: string, back: string) => {
    setDeckCards((prev) => prev.map((c) => (c.id === id ? { ...c, front, back } : c)))
  }, [])

  const handleCardDeleted = useCallback((id: string) => {
    setDeckCards((prev) => prev.filter((c) => c.id !== id))
    setDeckStats((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }))
  }, [])

  // ---- Derived data (all from what the page loaded: no AI) ----
  const totalDue = decks.reduce((s, d) => s + d.dueCount, 0)
  const totalCards = decks.reduce((s, d) => s + d.totalCards, 0)

  const lastWeek = stats?.retentionByWeek?.[stats.retentionByWeek.length - 1]
  const retainedWeek = lastWeek && lastWeek.total > 0 && lastWeek.rate >= 0 ? lastWeek.rate : null

  const summary = useMemo<ReactNode>(() => {
    if (decks.length === 0) return t('appViews.revision.summaryEmpty')
    const strong = (name: string) => <bdi className="text-foreground">{name}</bdi>
    let first: ReactNode
    if (totalDue > 0) {
      const byGroup = new Map<string, number>()
      for (const d of decks) {
        if (d.dueCount <= 0) continue
        const key = d.notebookName || d.name
        byGroup.set(key, (byGroup.get(key) || 0) + d.dueCount)
      }
      const [topName] = [...byGroup.entries()].sort((a, b) => b[1] - a[1])[0]
      const key =
        totalDue === 1 ? 'summaryDueOne' : byGroup.size === 1 ? 'summaryDueAll' : 'summaryDueMost'
      first = withSlot(
        t(`appViews.revision.${key}`, { count: num(totalDue), name: SLOT }),
        strong(topName),
      )
    } else {
      const now = Date.now()
      const next = decks
        .map((d) => (d.nextReviewAt ? new Date(d.nextReviewAt).getTime() : NaN))
        .filter((ms) => Number.isFinite(ms) && ms > now)
        .sort((a, b) => a - b)[0]
      first = next
        ? t('appViews.revision.summaryUpToDate', {
            when: formatInDays(Math.ceil((next - now) / DAY_MS), locale, 'long'),
          })
        : t('appViews.revision.summaryUpToDateNoNext')
    }
    let second: string | null = null
    if (stats && stats.streak >= 2)
      second = t('appViews.revision.summaryStreak', { count: num(stats.streak) })
    else if (retainedWeek !== null) {
      second = t('appViews.revision.summaryRetained', {
        percent: new Intl.NumberFormat(locale, {
          style: 'percent',
          maximumFractionDigits: 0,
        }).format(retainedWeek / 100),
      })
    }
    return (
      <>
        {first}
        {second ? <> {second}</> : null}
      </>
    )
  }, [decks, totalDue, stats, retainedWeek, t, num, locale])

  const startTarget = useMemo(() => {
    if (reviewMode === 'due') {
      return (
        [...decks].filter((d) => d.dueCount > 0).sort((a, b) => b.dueCount - a.dueCount)[0] ?? null
      )
    }
    return decks.find((d) => d.totalCards > 0) ?? null
  }, [decks, reviewMode])

  const nextDecks = useMemo(
    () =>
      decks
        .filter((d) => d.id !== activeDeckId && d.dueCount > 0)
        .sort((a, b) => b.dueCount - a.dueCount)
        .slice(0, 3)
        .map((deck) => ({ deck, hue: deckHue(deck, notebooks) })),
    [decks, activeDeckId, notebooks],
  )

  const reviewModeControl = (
    <div className={segmentedTrackClass} role="radiogroup" aria-label={t('flashcards.reviewMode')}>
      {(['due', 'all'] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          role="radio"
          aria-checked={reviewMode === mode}
          onClick={() => setReviewMode(mode)}
          className={segmentClass(reviewMode === mode)}
        >
          {mode === 'due' ? t('flashcards.reviewModeDue') : t('flashcards.reviewModeAll')}
        </button>
      ))}
    </div>
  )

  const fadeIn = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: 0.16, ease: 'easeOut' as const },
  }
  const bigNumber =
    'block font-serif text-[40px] font-normal leading-none tracking-[-0.01em] text-foreground tabular-nums'
  const bigLabel = 'mt-2 block text-[13px] text-muted-foreground'
  const panel = 'rounded-[18px] border border-border bg-card p-5'
  const sectionTitle = 'text-[15px] font-semibold text-foreground'
  const loading = loadingDecks

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-background">
      <div className={cn(VIEW_FRAME_CLASS, VIEW_TOP_CLASS, 'pb-20')}>
        <header>
          <h1 className="font-serif text-[44px] font-normal leading-[1.02] tracking-[-0.025em] text-foreground sm:text-[56px] md:text-[60px]">
            {t('nav.revision')}
          </h1>
          {loading ? (
            <div
              className="mt-4 h-7 w-full max-w-[560px] animate-pulse rounded bg-muted motion-reduce:animate-none"
              aria-hidden
            />
          ) : (
            <p className="mt-3 max-w-[680px] font-serif text-[20px] leading-[1.45] text-body-ink md:text-[23px]">
              {summary}
            </p>
          )}
          {!loading && decks.length > 0 ? (
            <p className="mt-3 font-mono text-xs text-muted-foreground tabular-nums">
              {t(
                decks.length === 1 ? 'appViews.revision.decksOne' : 'appViews.revision.decksOther',
                { count: num(decks.length) },
              )}
              {' · '}
              {t(totalCards === 1 ? 'appViews.revision.cardsOne' : 'appViews.revision.cardsOther', {
                count: num(totalCards),
              })}
              {stats ? (
                <>
                  {' · '}
                  {t('appViews.revision.masteredCount', { count: num(stats.masteredCount) })}
                </>
              ) : null}
            </p>
          ) : null}
          {!loading && decks.length > 0 ? (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="ink"
                className="h-10 px-5"
                disabled={!startTarget || startingDeckId !== null}
                onClick={() => startTarget && void openDeckSession(startTarget.id, reviewMode)}
              >
                {startingDeckId && startingDeckId === startTarget?.id ? (
                  <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />
                ) : null}
                {t('appViews.revision.startSession')}
              </Button>
              {reviewModeControl}
            </div>
          ) : null}
        </header>

        {loading ? (
          <div className="mt-12 grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-[260px] animate-pulse rounded-[16px] bg-surface-subtle motion-reduce:animate-none"
              />
            ))}
          </div>
        ) : decks.length === 0 ? (
          <RevisionNotePicker
            onSaved={() => {
              void loadDecks()
              void loadStats()
            }}
          />
        ) : (
          <>
            {/* Paquets */}
            <section aria-labelledby="revision-decks" className="mt-12">
              <h2 id="revision-decks" className={sectionTitle}>
                {t('appViews.revision.decksTitle')}
              </h2>
              <div className="mt-4 grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3">
                {decks.map((deck) => {
                  const hue = deckHue(deck, notebooks)
                  return (
                    <DeckCard
                      key={deck.id}
                      deck={deck}
                      hueSolid={hue.solid}
                      cover={<GeneratedCover seed={deck.id} hue={hue} />}
                      expanded={expandedDeckId === deck.id}
                      loadingDetails={loadingExpandedDeckId === deck.id}
                      confirmingDelete={confirmDeleteDeckId === deck.id}
                      deleting={deletingDeckId === deck.id}
                      starting={startingDeckId === deck.id}
                      onToggle={() => void toggleDeckDetails(deck.id)}
                      onReview={() => void openDeckSession(deck.id, reviewMode)}
                      onAskDelete={() => setConfirmDeleteDeckId(deck.id)}
                      onCancelDelete={() => setConfirmDeleteDeckId(null)}
                      onDelete={() => void handleDeleteDeck(deck.id)}
                    />
                  )
                })}
              </div>

              <AnimatePresence initial={false}>
                {expandedDeck &&
                loadingExpandedDeckId !== expandedDeck.id &&
                activeDeckId === expandedDeck.id ? (
                  <motion.section
                    key={`deck-details-${expandedDeck.id}`}
                    ref={detailsRef}
                    {...fadeIn}
                    aria-label={t('appViews.revision.cardsOf', { name: expandedDeck.name })}
                    className={cn(panel, 'mt-[18px]')}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <NotebookTile
                        name={expandedDeck.notebookName || expandedDeck.name}
                        hue={deckHue(expandedDeck, notebooks)}
                        size={32}
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-[15px] font-semibold text-foreground">
                          {t('appViews.revision.cardsOf', { name: expandedDeck.name })}
                        </h3>
                        <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground tabular-nums">
                          <span>{t('flashcards.statTotal', { count: num(deckStats.total) })}</span>
                          <span>{t('flashcards.statDue', { count: num(deckStats.due) })}</span>
                          <span>
                            {t('flashcards.statMastered', { count: num(deckStats.mastered) })}
                          </span>
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full px-3"
                        disabled={deckCards.length === 0}
                        onClick={() => startSession(expandedDeck.id, deckCards, reviewMode)}
                      >
                        {t('flashcards.startReview')}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setExpandedDeckId(null)}
                        aria-label={t('appViews.revision.hideCards')}
                        title={t('appViews.revision.hideCards')}
                      >
                        <X size={14} />
                      </Button>
                    </div>
                    {deckCards.length === 0 ? (
                      <p className="pt-4 text-[13px] text-muted-foreground">
                        {t('appViews.revision.deckEmpty')}
                      </p>
                    ) : (
                      <ul className="custom-scrollbar mt-4 max-h-[26rem] divide-y divide-border overflow-y-auto border-t border-border pe-1">
                        {deckCards.map((card) => (
                          <CardEditRow
                            key={card.id}
                            card={card}
                            onSaved={handleCardSaved}
                            onDeleted={handleCardDeleted}
                          />
                        ))}
                      </ul>
                    )}
                  </motion.section>
                ) : null}
              </AnimatePresence>
            </section>

            {/* Progression */}
            <section aria-labelledby="revision-progress" className="mt-14">
              <h2 id="revision-progress" className={sectionTitle}>
                {t('appViews.revision.progressTitle')}
              </h2>
              {loadingStats ? (
                <div
                  className="mt-4 h-[200px] animate-pulse rounded-[18px] bg-surface-subtle motion-reduce:animate-none"
                  aria-busy="true"
                />
              ) : stats ? (
                <>
                  <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
                    <div>
                      <dd className={bigNumber}>{num(totalDue)}</dd>
                      <dt className={bigLabel}>{t('appViews.revision.statDue')}</dt>
                    </div>
                    <div>
                      <dd className={bigNumber}>
                        {retainedWeek !== null
                          ? new Intl.NumberFormat(locale, {
                              style: 'percent',
                              maximumFractionDigits: 0,
                            }).format(retainedWeek / 100)
                          : '—'}
                      </dd>
                      <dt className={bigLabel}>{t('appViews.revision.retainedWeek')}</dt>
                    </div>
                    <div>
                      <dd className={bigNumber}>
                        {t('todayView.streakDays', { count: num(stats.streak) })}
                      </dd>
                      <dt className={bigLabel}>{t('flashcards.streak')}</dt>
                    </div>
                    <div>
                      <dd className={bigNumber}>
                        {num(stats.masteredCount)}
                        <span className="text-muted-foreground">/{num(stats.totalCards)}</span>
                      </dd>
                      <dt className={bigLabel}>{t('appViews.revision.masteredLabel')}</dt>
                    </div>
                  </dl>

                  <div className="mt-8 grid gap-[18px] lg:grid-cols-[minmax(0,1fr)_auto]">
                    <section className={cn(panel, 'min-w-0')}>
                      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4">
                        <h3 className={sectionTitle}>{t('flashcards.retentionCurve')}</h3>
                        <p className="text-xs text-muted-foreground">
                          {t('flashcards.retentionCurveHint')}
                        </p>
                      </div>
                      <RetentionCurve data={stats.retentionByWeek} />
                    </section>
                    <section className={cn(panel, 'min-w-0')}>
                      <RevisionHeatmap
                        data={stats.heatmap}
                        titleClassName="text-[15px] font-semibold"
                      />
                    </section>
                  </div>

                  {stats.difficultCards.length > 0 ? (
                    <section className={cn(panel, 'mt-[18px]')}>
                      <div className="mb-2 flex items-baseline justify-between">
                        <h3 className={sectionTitle}>{t('flashcards.difficultCards')}</h3>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {t(
                            stats.difficultCards.length === 1
                              ? 'appViews.revision.cardsOne'
                              : 'appViews.revision.cardsOther',
                            { count: num(stats.difficultCards.length) },
                          )}
                        </span>
                      </div>
                      <ul className="custom-scrollbar max-h-96 divide-y divide-border overflow-y-auto">
                        {stats.difficultCards.map((c) => {
                          const deck = decks.find((d) => d.id === c.deckId)
                          return (
                            <li
                              key={c.id}
                              className="group/hard flex items-center justify-between gap-3 py-2.5"
                            >
                              <div className="min-w-0 flex-1">
                                <p
                                  dir="auto"
                                  className="truncate text-start text-[13px] font-medium text-foreground"
                                >
                                  {c.front}
                                </p>
                                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <span
                                    aria-hidden
                                    className="size-2 shrink-0 rounded-[3px]"
                                    style={{ background: deckHue(deck ?? null, notebooks).solid }}
                                  />
                                  <span className="truncate">{c.deckName}</span>
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-3">
                                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                                  EF {c.easinessFactor.toFixed(2)}
                                </span>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void openDeckSession(c.deckId, reviewMode)}
                                  className="rounded-full px-3 transition-opacity duration-150 md:opacity-0 md:group-hover/hard:opacity-100 md:group-focus-within/hard:opacity-100 motion-reduce:transition-none"
                                >
                                  {t('flashcards.review')}
                                </Button>
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  ) : null}
                </>
              ) : null}
            </section>
          </>
        )}
      </div>

      {isSessionActive ? (
        <RevisionSession
          title={activeDeck?.notebookName || activeDeck?.name || t('flashcards.activeDeck')}
          hue={deckHue(activeDeck ?? null, notebooks)}
          cards={sessionCards}
          currentIndex={currentIndex}
          isFlipped={isFlipped}
          finished={isSessionFinished}
          reviewing={reviewing}
          highlightedGrade={highlightedGrade}
          grades={sessionGrades}
          durationSeconds={sessionDurationSeconds}
          streak={stats?.streak ?? 0}
          retainedWeek={retainedWeek}
          nextDecks={nextDecks}
          onFlip={() => setIsFlipped((f) => !f)}
          onGrade={(g) => void handleEvaluate(g)}
          onPrev={() => {
            setCurrentIndex((i) => Math.max(0, i - 1))
            setIsFlipped(false)
          }}
          onNext={() => {
            setCurrentIndex((i) => Math.min(sessionCards.length - 1, i + 1))
            setIsFlipped(false)
          }}
          onExit={exitSession}
          onStartDeck={(deckId) => {
            stopTimer()
            void openDeckSession(deckId, reviewMode)
          }}
          onReviewAll={() => activeDeckId && startSession(activeDeckId, deckCards, 'all')}
        />
      ) : null}
    </div>
  )
}
