'use client'

import { useEffect, useState } from 'react'
import { Info, X } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import type { StructuredViewMode } from '@/lib/structured-views/types'

const DISMISS_PREFIX = 'memento-structured-help-dismissed-'

type StructuredViewsHelpBannerProps = {
  notebookId: string
  mode: StructuredViewMode
}

export function StructuredViewsHelpBanner({ notebookId, mode }: StructuredViewsHelpBannerProps) {
  const { t } = useLanguage()
  const storageKey = `${DISMISS_PREFIX}${notebookId}-${mode}`
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    try {
      setVisible(localStorage.getItem(storageKey) !== '1')
    } catch {
      setVisible(true)
    }
  }, [storageKey])

  if (!visible || (mode !== 'table' && mode !== 'kanban')) return null

  const message =
    mode === 'kanban'
      ? t('structuredViews.helpBanner.kanban')
      : t('structuredViews.helpBanner.table')

  return (
    <div className="mb-4 flex items-start gap-3 rounded-lg border border-border bg-surface-subtle px-3.5 py-2.5">
      <Info size={14} className="mt-[3px] shrink-0 text-muted-foreground" aria-hidden />
      <p className="flex-1 text-[13px] leading-relaxed text-muted-foreground">{message}</p>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(storageKey, '1')
          } catch {
            /* ignore */
          }
          setVisible(false)
        }}
        className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t('structuredViews.helpBanner.dismiss')}
        title={t('structuredViews.helpBanner.dismiss')}
      >
        <X size={14} />
      </button>
    </div>
  )
}
