'use client'

import { Table2, Wand2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { BootstrapStructuredTarget } from '@/lib/structured-views/bootstrap-structured-notebook'

type StructuredViewsIntroProps = {
  target: BootstrapStructuredTarget
  enabling?: boolean
  onEnable: () => void
  onOpenWizard?: () => void
}

export function StructuredViewsIntro({
  target,
  enabling,
  onEnable,
  onOpenWizard,
}: StructuredViewsIntroProps) {
  const { t } = useLanguage()

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-8">
      <div className="space-y-2">
        <div className="flex items-center gap-2.5">
          <Table2 size={16} className="text-muted-foreground" aria-hidden />
          <h2 className="font-serif text-[28px] font-normal leading-tight tracking-[-0.015em] text-foreground">
            {t('structuredViews.intro.databaseTitle')}
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-body-ink">
          {t('structuredViews.intro.databaseBody')}
        </p>
      </div>

      <div className="space-y-4 border-t border-border pt-5">
        <p className="text-[13px] text-muted-foreground leading-relaxed">
          {target === 'kanban'
            ? t('structuredViews.intro.activateKanbanHint')
            : t('structuredViews.intro.activateTableHint')}
        </p>
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            disabled={enabling}
            onClick={onEnable}
            className={cn(
              // Main action of the view: ink pill.
              'inline-flex h-[34px] items-center rounded-full px-4 text-[13px] font-medium transition-colors max-md:h-11',
              'bg-foreground text-background hover:bg-foreground/85 disabled:opacity-50',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            )}
          >
            {enabling
              ? t('structuredViews.intro.enabling')
              : t('structuredViews.intro.enableTable')}
          </button>
          {onOpenWizard && (
            <button
              type="button"
              onClick={onOpenWizard}
              className="inline-flex h-[34px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-11"
            >
              <Wand2 size={13} aria-hidden />
              {t('structuredViews.wizard.openFromKanban')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
