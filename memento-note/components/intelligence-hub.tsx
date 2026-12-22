'use client'

import { DATA_COLORS } from '@/lib/theme/data-colors'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'motion/react'
import {
  Sparkles,
  Lightbulb,
  Bot,
  GitBranch,
  GitCompare,
  X,
  RefreshCw,
  Loader2,
  ArrowRight,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { DashboardSection, DashboardRowsSkeleton } from '@/components/dashboard-widget-title-row'
import { MEMORY_ECHO_LEGACY_EN_FALLBACKS } from '@/lib/ai/memory-echo-i18n'
import { pathNoteTitle } from '@/lib/dashboard/path-title'

// ─── Types ─────────────────────────────────────────────

interface IntelBriefingInsight {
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

interface IntelBridgeNote {
  noteId: string
  bridgeScore: number
  clusterNames?: string[]
  note?: { id: string; title: string | null; content?: string }
}

interface IntelBridgeSuggestion {
  clusterAId: number
  clusterBId: number
  clusterAName: string
  clusterBName: string
  suggestedTitle: string
  suggestedContent: string
  justification: string
}

interface IntelAgentAction {
  id: string
  agentName: string
  result: string | null
  createdAt: string
}

type IntelFilter = 'all' | 'connections' | 'bridges' | 'ideas' | 'agents'

type IntelItem =
  | { kind: 'insight'; id: string; priority: number; insight: IntelBriefingInsight }
  | { kind: 'bridge'; id: string; priority: number; bridge: IntelBridgeNote }
  | { kind: 'suggestion'; id: string; priority: number; suggestion: IntelBridgeSuggestion }
  | { kind: 'agent'; id: string; priority: number; agent: IntelAgentAction }

const FILTER_KINDS: Record<IntelFilter, IntelItem['kind'][] | null> = {
  all: null,
  connections: ['insight'],
  bridges: ['bridge'],
  ideas: ['suggestion'],
  agents: ['agent'],
}

const KIND_ICON: Record<IntelItem['kind'], LucideIcon> = {
  insight: Sparkles,
  bridge: GitBranch,
  suggestion: Lightbulb,
  agent: Bot,
}

/** Rows shown before "show all". */
const COLLAPSED_COUNT = 5

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatRelativeTime(
  dateStr: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)
  if (mins < 1) return t('time.justNow')
  if (mins < 60) return t('time.minutesAgo', { count: mins })
  if (hours < 24) return t('time.hoursAgo', { count: hours })
  return t('time.daysAgo', { count: days })
}

function ThemePill({ name, index }: { name: string; index: number }) {
  return (
    <span
      className="inline-flex max-w-[45%] items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground"
      title={name}
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: DATA_COLORS[index % DATA_COLORS.length] }}
        aria-hidden
      />
      <span className="truncate">{name}</span>
    </span>
  )
}

// ─── Props ─────────────────────────────────────────────

interface IntelligenceHubProps {
  loading: boolean
  aiActive: boolean
  hasAiConsent: boolean
  providerReady: boolean
  memoryEchoEnabled: boolean
  insights: IntelBriefingInsight[]
  bridgeNotes: IntelBridgeNote[]
  bridgeSuggestions: IntelBridgeSuggestion[]
  agentActions: IntelAgentAction[]
  onNoteSelect: (noteId: string) => void
  onRefreshEcho: () => void
  onEnableAi: () => void
  echoRefreshing: boolean
  onDismissInsight: (insight: IntelBriefingInsight) => void
  onDismissBridgeSuggestion: (s: IntelBridgeSuggestion) => void
  onCreateBridgeSuggestion: (s: IntelBridgeSuggestion) => void
  onOpenInsightNote: (
    insight: IntelBriefingInsight,
    noteId: string,
    peekNoteId?: string | null,
  ) => void
  dismissingInsightId: string | null
  actingBridgeSuggestionKey: string | null
  prefersReducedMotion: boolean
  excludeBridgeSuggestionKeys?: string[]
}

// ─── Component ─────────────────────────────────────────

/** "Found by AI" : one list of AI finds, the selected one opens in place with its actions. */
export function IntelligenceHub({
  loading,
  aiActive,
  hasAiConsent,
  providerReady,
  insights,
  bridgeNotes,
  bridgeSuggestions,
  agentActions,
  onNoteSelect,
  onRefreshEcho,
  onEnableAi,
  echoRefreshing,
  onDismissInsight,
  onDismissBridgeSuggestion,
  onCreateBridgeSuggestion,
  onOpenInsightNote,
  dismissingInsightId,
  actingBridgeSuggestionKey,
  prefersReducedMotion,
  excludeBridgeSuggestionKeys,
}: IntelligenceHubProps) {
  const router = useRouter()
  const { t } = useLanguage()
  const [filter, setFilter] = useState<IntelFilter>('all')
  const [activeIndex, setActiveIndex] = useState(0)
  const [showAll, setShowAll] = useState(false)

  const localizeInsightText = useCallback(
    (insight: IntelBriefingInsight) => {
      const text = insight.insight.trim()
      if (MEMORY_ECHO_LEGACY_EN_FALLBACKS.has(text)) {
        if (insight.note1Excerpt && insight.note2Excerpt) {
          return t('homeDashboard.connectionBetween', {
            note1: insight.note1.title || insight.note1Excerpt.slice(0, 50),
            note2: insight.note2.title || insight.note2Excerpt.slice(0, 50),
          })
        }
        return t('memoryEcho.defaultInsight')
      }
      return text
    },
    [t],
  )

  const allItems = useMemo(() => {
    const insightNoteIds = new Set<string>()
    for (const i of insights) {
      insightNoteIds.add(i.note1.id)
      insightNoteIds.add(i.note2.id)
    }

    const items: IntelItem[] = []

    for (const insight of insights) {
      items.push({
        kind: 'insight',
        id: `insight-${insight.id}`,
        priority: (insight.viewed ? 40 : 100) + insight.score * 10,
        insight,
      })
    }

    for (const bridge of bridgeNotes) {
      if (insightNoteIds.has(bridge.noteId)) continue
      items.push({
        kind: 'bridge',
        id: `bridge-${bridge.noteId}`,
        priority: 60 + bridge.bridgeScore * 10,
        bridge,
      })
    }

    const hiddenSuggestions = new Set(excludeBridgeSuggestionKeys ?? [])
    for (const suggestion of bridgeSuggestions) {
      const key = `${suggestion.clusterAId}-${suggestion.clusterBId}`
      if (hiddenSuggestions.has(key)) continue
      items.push({
        kind: 'suggestion',
        id: `suggestion-${key}`,
        priority: 80,
        suggestion,
      })
    }

    for (const agent of agentActions) {
      items.push({
        kind: 'agent',
        id: `agent-${agent.id}`,
        priority: 30,
        agent,
      })
    }

    return items.sort((a, b) => b.priority - a.priority).slice(0, 10)
  }, [insights, bridgeNotes, bridgeSuggestions, agentActions, excludeBridgeSuggestionKeys])

  const counts = useMemo(
    () => ({
      all: allItems.length,
      connections: allItems.filter((i) => i.kind === 'insight').length,
      bridges: allItems.filter((i) => i.kind === 'bridge').length,
      ideas: allItems.filter((i) => i.kind === 'suggestion').length,
      agents: allItems.filter((i) => i.kind === 'agent').length,
    }),
    [allItems],
  )

  const filteredItems = useMemo(() => {
    const kinds = FILTER_KINDS[filter]
    if (!kinds) return allItems
    return allItems.filter((i) => kinds.includes(i.kind))
  }, [allItems, filter])

  useEffect(() => {
    setActiveIndex(0)
  }, [filter])

  useEffect(() => {
    if (activeIndex >= filteredItems.length && filteredItems.length > 0) {
      setActiveIndex(filteredItems.length - 1)
    }
  }, [activeIndex, filteredItems.length])

  const newCount = insights.filter((i) => !i.viewed).length
  const visibleItems = showAll ? filteredItems : filteredItems.slice(0, COLLAPSED_COUNT)
  const hiddenCount = filteredItems.length - visibleItems.length

  const filters: { key: IntelFilter; label: string }[] = [
    { key: 'all', label: t('homeDashboard.intelFilterAll') },
    { key: 'connections', label: t('homeDashboard.intelFilterConnections') },
    { key: 'bridges', label: t('homeDashboard.intelFilterBridges') },
    { key: 'ideas', label: t('homeDashboard.intelFilterIdeas') },
    { key: 'agents', label: t('homeDashboard.intelFilterAgents') },
  ]
  const kindsPresent = filters.filter((f) => f.key !== 'all' && counts[f.key] > 0).length

  const rowSummary = (item: IntelItem): { title: string; meta: string } => {
    switch (item.kind) {
      case 'insight': {
        const a =
          pathNoteTitle(item.insight.note1.title, item.insight.note1Excerpt) ||
          t('homeDashboard.untitled')
        const b =
          pathNoteTitle(item.insight.note2.title, item.insight.note2Excerpt) ||
          t('homeDashboard.untitled')
        return { title: `${a} ↔ ${b}`, meta: `${Math.round(item.insight.score * 100)}%` }
      }
      case 'bridge':
        return {
          title:
            pathNoteTitle(item.bridge.note?.title, item.bridge.note?.content) ||
            t('homeDashboard.untitled'),
          meta: `${t('homeDashboard.bridgeNote')} · ${Math.round(item.bridge.bridgeScore * 100)}%`,
        }
      case 'suggestion':
        return { title: item.suggestion.suggestedTitle, meta: t('homeDashboard.intelMissingLink') }
      case 'agent':
        return { title: item.agent.agentName, meta: formatRelativeTime(item.agent.createdAt, t) }
    }
  }

  const renderDetail = (item: IntelItem) => {
    switch (item.kind) {
      case 'insight': {
        const { insight } = item
        const text = localizeInsightText(insight)
        const excerpt = insight.note1Excerpt || insight.note2Excerpt
        const busy = dismissingInsightId === insight.id
        return (
          <>
            <p className="font-serif text-[15px] leading-relaxed text-foreground">« {text} »</p>
            {excerpt && (
              <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
                {excerpt}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-1 -ms-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenInsightNote(insight, insight.note1.id)}
              >
                {t('homeDashboard.intelOpenNote')}
                <ArrowRight className="rtl:rotate-180" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenInsightNote(insight, insight.note1.id, insight.note2.id)}
              >
                <GitCompare />
                {t('homeDashboard.intelCompare')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => onDismissInsight(insight)}
                className="ms-auto text-muted-foreground"
                title={t('homeDashboard.dismissConnection')}
              >
                {busy ? <Loader2 className="animate-spin" /> : <X />}
                {t('homeDashboard.dismiss')}
              </Button>
            </div>
          </>
        )
      }

      case 'bridge': {
        const { bridge } = item
        const excerpt = bridge.note?.content ? stripHtml(bridge.note.content).slice(0, 180) : ''
        const names = bridge.clusterNames ?? []
        return (
          <>
            {excerpt && (
              <p className="line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
                {excerpt}
              </p>
            )}
            {names.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {names.map((name, i) => (
                  <ThemePill key={`${bridge.noteId}-${name}`} name={name} index={i} />
                ))}
              </div>
            )}
            <div className="mt-3 -ms-2">
              <Button variant="ghost" size="sm" onClick={() => onNoteSelect(bridge.noteId)}>
                {t('homeDashboard.intelOpenNote')}
                <ArrowRight className="rtl:rotate-180" />
              </Button>
            </div>
          </>
        )
      }

      case 'suggestion': {
        const { suggestion } = item
        const key = `${suggestion.clusterAId}-${suggestion.clusterBId}`
        const busy = actingBridgeSuggestionKey === key
        return (
          <>
            <div className="flex items-center gap-2">
              <ThemePill name={suggestion.clusterAName} index={0} />
              <span className="h-px w-6 shrink-0 bg-border" aria-hidden />
              <ThemePill name={suggestion.clusterBName} index={1} />
            </div>
            <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
              {suggestion.suggestedContent}
            </p>
            <div className="mt-3 flex items-center gap-1">
              <Button
                variant="ai"
                size="sm"
                disabled={busy}
                onClick={() => onCreateBridgeSuggestion(suggestion)}
                className="h-8 px-3"
              >
                {busy ? <Loader2 className="animate-spin" /> : <GitBranch />}
                {t('homeDashboard.createBridgeNote')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => onDismissBridgeSuggestion(suggestion)}
                className="text-muted-foreground"
              >
                {t('homeDashboard.dismiss')}
              </Button>
            </div>
          </>
        )
      }

      case 'agent': {
        const { agent } = item
        return (
          <>
            {agent.result ? (
              <p className="line-clamp-4 text-[13px] leading-relaxed text-muted-foreground">
                {agent.result}
              </p>
            ) : (
              <p className="text-[13px] text-muted-foreground">
                {t('homeDashboard.intelAgentNoResult')}
              </p>
            )}
            <div className="mt-3 -ms-2">
              <Button variant="ghost" size="sm" onClick={() => router.push('/agents')}>
                {t('homeDashboard.intelViewAgent')}
                <ArrowRight className="rtl:rotate-180" />
              </Button>
            </div>
          </>
        )
      }
    }
  }

  return (
    <DashboardSection
      widgetId="intelligence"
      title={t('homeDashboard.aiFound')}
      meta={
        newCount > 0 ? (
          <span className="text-ai">
            {newCount} {t('homeDashboard.new')}
          </span>
        ) : null
      }
      actions={
        aiActive && allItems.length > 0 ? (
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onRefreshEcho}
            disabled={echoRefreshing}
            aria-label={t('homeDashboard.analyzeNotes')}
            title={t('homeDashboard.analyzeNotes')}
            className="text-muted-foreground"
          >
            {echoRefreshing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          </Button>
        ) : undefined
      }
    >
      {loading ? (
        <DashboardRowsSkeleton rows={3} />
      ) : !aiActive ? (
        <div className="flex flex-col items-start gap-2 py-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted-foreground">
            <Sparkles
              size={16}
              strokeWidth={1.75}
              className="mt-0.5 shrink-0 text-ai"
              aria-hidden
            />
            {!hasAiConsent
              ? t('homeDashboard.aiConsentRequired')
              : !providerReady
                ? t('homeDashboard.aiProviderUnavailable')
                : t('homeDashboard.memoryEchoDisabled')}
          </p>
          {!hasAiConsent && (
            <Button variant="ai" size="sm" onClick={onEnableAi} className="h-8 shrink-0 px-3">
              {t('homeDashboard.enableAi')}
            </Button>
          )}
        </div>
      ) : allItems.length === 0 ? (
        <div className="flex flex-col items-start gap-2 py-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted-foreground">
            <Sparkles
              size={16}
              strokeWidth={1.75}
              className="mt-0.5 shrink-0 text-ai"
              aria-hidden
            />
            {t('homeDashboard.noConnections')}
          </p>
          <Button
            variant="ai"
            size="sm"
            onClick={onRefreshEcho}
            disabled={echoRefreshing}
            className="h-8 shrink-0 px-3"
          >
            {echoRefreshing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            {t('homeDashboard.analyzeNotes')}
          </Button>
        </div>
      ) : (
        <>
          {kindsPresent > 1 && (
            <div
              role="radiogroup"
              aria-label={t('homeDashboard.aiFound')}
              className="mb-3 inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-muted p-0.5"
            >
              {filters.map((f) => {
                const count = counts[f.key]
                if (f.key !== 'all' && count === 0) return null
                const active = filter === f.key
                return (
                  <button
                    key={f.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setFilter(f.key)}
                    className={cn(
                      'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'bg-background text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {f.label}
                    <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
                  </button>
                )
              })}
            </div>
          )}

          {filteredItems.length === 0 ? (
            <p className="py-2 text-[13px] text-muted-foreground">
              {t('homeDashboard.intelFilterEmpty')}
            </p>
          ) : (
            <ul className="divide-y divide-border border-y border-border">
              {visibleItems.map((item, idx) => {
                const Icon = KIND_ICON[item.kind]
                const open = idx === activeIndex
                const { title, meta } = rowSummary(item)
                const unseen = item.kind === 'insight' && !item.insight.viewed
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-expanded={open}
                      className="group/row -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-3 text-start transition-colors duration-150 ease-out hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                    >
                      <Icon size={16} strokeWidth={1.75} className="shrink-0 text-ai" aria-hidden />
                      <span
                        className={cn(
                          'min-w-0 flex-1 truncate text-sm',
                          open ? 'font-medium text-foreground' : 'text-foreground',
                        )}
                      >
                        {title}
                      </span>
                      {unseen && (
                        <span
                          className="size-1.5 shrink-0 rounded-full bg-ai"
                          aria-label={t('homeDashboard.new')}
                        />
                      )}
                      <span className="max-w-[40%] shrink-0 truncate text-xs tabular-nums text-muted-foreground">
                        {meta}
                      </span>
                    </button>
                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div
                          key="detail"
                          initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                          transition={{
                            duration: prefersReducedMotion ? 0 : 0.18,
                            ease: 'easeOut',
                          }}
                          className="overflow-hidden"
                        >
                          <div className="pb-3 ps-7">{renderDetail(item)}</div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                )
              })}
            </ul>
          )}

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-2 inline-flex h-7 items-center rounded-md px-1.5 -ms-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('todayView.showMore', { count: hiddenCount })}
            </button>
          )}
        </>
      )}
    </DashboardSection>
  )
}
