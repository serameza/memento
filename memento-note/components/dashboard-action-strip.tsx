'use client'

import { motion } from 'motion/react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { localeForLanguage } from '@/components/dashboard-today-format'

interface DashboardActionStripProps {
  inboxCount: number
  dueFlashcards: number
  /** Links found (new connections + bridge ideas): shown in the AI colour. */
  discoveryCount: number
  themeCount: number
  /** Kept for callers; reminders have their own module in the briefing. */
  reminderCount?: number
  inboxPulse?: number
  loading?: boolean
  onInbox: () => void
  onReview: () => void
  onReminders?: () => void
  onDiscoveries: () => void
  onThemes: () => void
  prefersReducedMotion?: boolean
}

/** The day in at most four figures (those above zero): large serif numbers with their label. Each one opens its view. */
export function DashboardActionStrip({
  inboxCount,
  dueFlashcards,
  discoveryCount,
  themeCount,
  inboxPulse = 0,
  loading,
  onInbox,
  onReview,
  onDiscoveries,
  onThemes,
  prefersReducedMotion,
}: DashboardActionStripProps) {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)

  // A figure at zero says nothing: it is not shown (and the strip disappears when all are at zero).
  const items = [
    {
      key: 'inbox',
      label: t('todayView.metricInbox'),
      short: t('todayView.metricInbox'),
      value: inboxCount,
      onClick: onInbox,
    },
    {
      key: 'review',
      label: t('todayView.metricCards'),
      short: t('todayView.metricCardsShort'),
      value: dueFlashcards,
      onClick: onReview,
    },
    {
      key: 'ai',
      label: t('todayView.metricLinks'),
      short: t('todayView.metricLinksShort'),
      value: discoveryCount,
      onClick: onDiscoveries,
      ai: true,
    },
    {
      key: 'themes',
      label: t('todayView.metricThemes'),
      short: t('todayView.metricThemes'),
      value: themeCount,
      onClick: onThemes,
      wide: true,
    },
  ].filter((item) => item.value > 0)

  if (loading) {
    return (
      <div className="flex h-[30px] items-end gap-7" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={cn(
              'h-6 w-24 animate-pulse rounded bg-muted motion-reduce:animate-none',
              i === 3 && 'max-sm:hidden',
            )}
          />
        ))}
      </div>
    )
  }

  if (items.length === 0) return null

  return (
    <nav
      aria-label={t('todayView.metricsLabel')}
      className="flex flex-wrap items-baseline gap-x-[18px] gap-y-2 sm:gap-x-7"
    >
      {items.map((item) => {
        const pulse = item.key === 'inbox' && inboxPulse > 0 && !prefersReducedMotion
        return (
          <button
            key={item.key}
            type="button"
            onClick={item.onClick}
            className={cn(
              'group/metric -mx-1 flex flex-col rounded-md px-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-baseline sm:gap-2',
              item.wide && 'max-sm:hidden',
            )}
          >
            <motion.span
              key={pulse ? `pulse-${inboxPulse}` : item.key}
              initial={pulse ? { scale: 1.15 } : false}
              animate={{ scale: 1 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              className={cn(
                'inline-block font-serif text-[28px] font-normal leading-none tabular-nums sm:text-3xl',
                item.ai ? 'text-ai' : 'text-foreground',
              )}
            >
              {item.value.toLocaleString(locale)}
            </motion.span>
            <span className="mt-1 text-xs text-muted-foreground transition-colors duration-150 group-hover/metric:text-foreground sm:mt-0 sm:text-[13px] motion-reduce:transition-none">
              <span className="sm:hidden">{item.short}</span>
              <span className="max-sm:hidden">{item.label}</span>
            </span>
          </button>
        )
      })}
    </nav>
  )
}
