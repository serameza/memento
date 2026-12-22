'use client'

import { useState, useRef } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Bot, ChevronLeft, ChevronRight, Loader2, Check } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { DashboardSection, DashboardRowsSkeleton } from '@/components/dashboard-widget-title-row'

interface AgentSuggestion {
  id: string
  topic: string
  reason: string
  relatedNoteCount: number
  suggestedFrequency: string
}

interface CreatedAgentNotice {
  id: string | null
  topic: string
}

interface DashboardAgentCarouselProps {
  suggestions: AgentSuggestion[]
  loading?: boolean
  actingId: string | null
  formatFrequency: (f: string) => string
  onAccept: (id: string) => void
  onDismiss: (id: string) => void
  createdAgent?: CreatedAgentNotice | null
  onOpenCreated?: () => void
  onClearCreated?: () => void
  prefersReducedMotion?: boolean
}

export function DashboardAgentCarousel({
  suggestions,
  loading,
  actingId,
  formatFrequency,
  onAccept,
  onDismiss,
  createdAgent,
  onOpenCreated,
  onClearCreated,
  prefersReducedMotion,
}: DashboardAgentCarouselProps) {
  const { t } = useLanguage()
  const [idx, setIdx] = useState(0)
  const directionRef = useRef(1)
  const safeIdx = suggestions.length === 0 ? 0 : Math.min(idx, suggestions.length - 1)

  const goPrev = () => {
    directionRef.current = -1
    setIdx((i) => Math.max(0, i - 1))
  }
  const goNext = () => {
    directionRef.current = 1
    setIdx((i) => Math.min(suggestions.length - 1, i + 1))
  }

  const showCreated = !!createdAgent
  const showNav = !loading && !showCreated && suggestions.length > 1

  const navActions = showNav ? (
    <div className="flex items-center">
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={goPrev}
        disabled={safeIdx === 0}
        aria-label={t('homeDashboard.intelPrev')}
        title={t('homeDashboard.intelPrev')}
      >
        <ChevronLeft className="rtl:rotate-180" />
      </Button>
      <span className="px-1 font-mono text-xs tabular-nums text-muted-foreground">
        {safeIdx + 1}/{suggestions.length}
      </span>
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={goNext}
        disabled={safeIdx >= suggestions.length - 1}
        aria-label={t('homeDashboard.intelNext')}
        title={t('homeDashboard.intelNext')}
      >
        <ChevronRight className="rtl:rotate-180" />
      </Button>
    </div>
  ) : null

  return (
    <DashboardSection
      widgetId="agents"
      title={t('homeDashboard.suggestedResearch')}
      actions={navActions}
    >
      {loading ? (
        <DashboardRowsSkeleton rows={2} />
      ) : showCreated && createdAgent ? (
        <div className="py-1">
          <div className="flex items-start gap-2.5">
            <Check size={16} className="mt-0.5 shrink-0 text-success" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">
                {t('homeDashboard.agentCreatedInCard')}
              </p>
              {createdAgent.topic ? (
                <p className="mt-0.5 text-[13px] text-muted-foreground">{createdAgent.topic}</p>
              ) : null}
            </div>
          </div>
          <div className="mt-3 flex gap-1 ps-6 -ms-2">
            <Button variant="ghost" size="sm" onClick={onOpenCreated}>
              {t('homeDashboard.agentOpenCreated')}
            </Button>
            {suggestions.length > 0 && onClearCreated ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={onClearCreated}
              >
                {t('homeDashboard.agentSeeNextSuggestion')}
              </Button>
            ) : null}
          </div>
        </div>
      ) : suggestions.length === 0 ? (
        <p className="py-1 text-[13px] leading-relaxed text-muted-foreground">
          {t('homeDashboard.agentsEmpty')}
        </p>
      ) : (
        <AgentSlide
          current={suggestions[safeIdx]}
          direction={directionRef.current}
          actingId={actingId}
          formatFrequency={formatFrequency}
          onAccept={onAccept}
          onDismiss={onDismiss}
          prefersReducedMotion={prefersReducedMotion}
          t={t}
        />
      )}
    </DashboardSection>
  )
}

function AgentSlide({
  current,
  direction,
  actingId,
  formatFrequency,
  onAccept,
  onDismiss,
  prefersReducedMotion,
  t,
}: {
  current: AgentSuggestion
  direction: number
  actingId: string | null
  formatFrequency: (f: string) => string
  onAccept: (id: string) => void
  onDismiss: (id: string) => void
  prefersReducedMotion?: boolean
  t: (key: string) => string
}) {
  const slide = prefersReducedMotion
    ? { initial: {}, animate: {}, exit: {} }
    : {
        initial: { opacity: 0, x: 10 * direction },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -10 * direction },
      }
  const busy = actingId === current.id

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={current.id}
        initial={slide.initial}
        animate={slide.animate}
        exit={slide.exit}
        transition={{ duration: prefersReducedMotion ? 0 : 0.16, ease: 'easeOut' }}
        className="flex items-start gap-2.5 py-1"
      >
        <Bot size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-ai" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug text-foreground">{current.topic}</p>
          <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
            {current.reason}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            <span className="tabular-nums">{current.relatedNoteCount}</span>{' '}
            {t('homeDashboard.notes')} · {formatFrequency(current.suggestedFrequency)}
          </p>
          <div className="mt-2.5 flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => onAccept(current.id)}
              className="bg-ai-soft text-ai hover:bg-ai-soft hover:text-ai hover:opacity-90"
            >
              {busy ? <Loader2 className="animate-spin" /> : null}
              {t('homeDashboard.createAgent')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => onDismiss(current.id)}
              className="text-muted-foreground"
            >
              {t('homeDashboard.dismiss')}
            </Button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
