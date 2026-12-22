'use client'

import { HelpCircle } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { DashboardWidgetId } from '@/lib/dashboard/layout'

interface DashboardWidgetHelpProps {
  widgetId: DashboardWidgetId
  className?: string
}

/** Small "?" next to a section title: explains the module in one sentence. */
export function DashboardWidgetHelp({ widgetId, className = '' }: DashboardWidgetHelpProps) {
  const { t } = useLanguage()
  const helpKey = `homeDashboard.widgetHelp.${widgetId}`
  const text = t(helpKey)

  if (text === helpKey) return null

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={`inline-flex size-6 items-center justify-center rounded-md text-faint-foreground opacity-0 transition-opacity duration-150 ease-out hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/section:opacity-100 data-[state=open]:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100 ${className}`}
          aria-label={t('homeDashboard.widgetHelpLabel')}
          title={t('homeDashboard.widgetHelpLabel')}
        >
          <HelpCircle size={14} strokeWidth={1.75} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3">
        <p className="text-[13px] font-medium text-foreground">
          {t(`homeDashboard.widgets.${widgetId}`)}
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{text}</p>
      </PopoverContent>
    </Popover>
  )
}
