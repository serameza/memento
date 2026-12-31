'use client'

import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { localeForLanguage } from '@/components/dashboard-today-format'

interface DashboardActionStripProps {
  /** Links found (new connections + bridge ideas): shown in the AI colour. */
  discoveryCount: number
  themeCount: number
  loading?: boolean
  onDiscoveries: () => void
  onThemes: () => void
}

/**
 * What the notes add up to: links found and themes, large serif numbers with their label. Each one
 * opens its view. The inbox and the cards due are said once, in the sentence above.
 */
export function DashboardActionStrip({
  discoveryCount,
  themeCount,
  loading,
  onDiscoveries,
  onThemes,
}: DashboardActionStripProps) {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)

  // A figure at zero says nothing: it is not shown (and the strip disappears when all are at zero).
  const items = [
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
      ai: false,
    },
  ].filter((item) => item.value > 0)

  if (loading || items.length === 0) return null

  return (
    <nav
      aria-label={t('todayView.metricsLabel')}
      className="flex flex-wrap items-baseline gap-x-[18px] gap-y-2 sm:gap-x-7"
    >
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={item.onClick}
          className="group/metric -mx-1 flex items-baseline gap-2 rounded-md px-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            className={cn(
              'inline-block font-serif text-[28px] font-normal leading-none tabular-nums sm:text-3xl',
              item.ai ? 'text-ai' : 'text-foreground',
            )}
          >
            {item.value.toLocaleString(locale)}
          </span>
          <span className="text-[13px] text-muted-foreground transition-colors duration-150 group-hover/metric:text-foreground motion-reduce:transition-none">
            <span className="sm:hidden">{item.short}</span>
            <span className="max-sm:hidden">{item.label}</span>
          </span>
        </button>
      ))}
    </nav>
  )
}
