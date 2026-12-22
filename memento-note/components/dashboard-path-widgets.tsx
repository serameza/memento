'use client'

import { ArrowRight, CheckCircle2, Circle, GitBranch, Loader2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { DashboardWidgetShell, DashboardEmptyLine } from '@/components/dashboard-catalog-widgets'
import { DashboardRowsSkeleton, dashboardRowClass } from '@/components/dashboard-widget-title-row'

interface DailyReviewItem {
  key: string
  label: string
  done: boolean
  count?: number
  onClick: () => void
}

export function DashboardDailyReview({
  items,
  loading,
}: {
  items: DailyReviewItem[]
  loading?: boolean
}) {
  const { t } = useLanguage()
  const doneCount = items.filter((i) => i.done).length

  return (
    <DashboardWidgetShell
      widgetId="daily-review"
      title={t('homeDashboard.widgets.daily-review')}
      meta={loading ? null : `${doneCount}/${items.length}`}
    >
      {loading ? (
        <DashboardRowsSkeleton rows={3} />
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.key}>
              <button type="button" onClick={item.onClick} className={dashboardRowClass}>
                {item.done ? (
                  <CheckCircle2 size={15} className="shrink-0 text-success" aria-hidden />
                ) : (
                  <Circle size={15} className="shrink-0 text-faint-foreground" aria-hidden />
                )}
                <span
                  className={`min-w-0 flex-1 truncate text-[13px] ${item.done ? 'text-muted-foreground line-through' : 'text-foreground'}`}
                >
                  {item.label}
                </span>
                {item.count !== undefined && item.count > 0 ? (
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {item.count}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {t('homeDashboard.dailyReviewHint')}
      </p>
    </DashboardWidgetShell>
  )
}

export function DashboardOpenLoops({
  loops,
  loading,
  onSelect,
}: {
  loops: Array<{ id: string; title: string | null; notebookId: string | null; daysStale: number }>
  loading?: boolean
  onSelect: (id: string, notebookId: string | null) => void
}) {
  const { t } = useLanguage()

  return (
    <DashboardWidgetShell widgetId="open-loops" title={t('homeDashboard.widgets.open-loops')}>
      {loading ? (
        <DashboardRowsSkeleton rows={2} />
      ) : loops.length === 0 ? (
        <DashboardEmptyLine>{t('homeDashboard.openLoopsEmpty')}</DashboardEmptyLine>
      ) : (
        <ul>
          {loops.map((loop) => (
            <li key={loop.id}>
              <button
                type="button"
                onClick={() => onSelect(loop.id, loop.notebookId)}
                className={dashboardRowClass}
              >
                <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                  {loop.title || t('homeDashboard.untitled')}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {t('homeDashboard.openLoopsStale', { days: loop.daysStale })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidgetShell>
  )
}

export function DashboardDailyNoteWidget({
  loading,
  onOpen,
}: {
  loading?: boolean
  onOpen: () => void
}) {
  const { t, language } = useLanguage()

  return (
    <DashboardWidgetShell widgetId="daily-note" title={t('homeDashboard.widgets.daily-note')}>
      {loading ? (
        <DashboardRowsSkeleton rows={1} />
      ) : (
        <button type="button" onClick={onOpen} className={dashboardRowClass}>
          <span className="min-w-0 flex-1 truncate font-serif text-[17px] font-medium text-foreground first-letter:uppercase">
            {new Date().toLocaleDateString(language, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground group-hover/row:text-foreground">
            {t('homeDashboard.dailyNoteOpen')}
            <ArrowRight size={12} className="rtl:rotate-180" aria-hidden />
          </span>
        </button>
      )}
    </DashboardWidgetShell>
  )
}

export function DashboardLinkSuggestions({
  paths,
  loading,
  onAction,
}: {
  paths: Array<{ id: string; title: string; description: string; score?: number }>
  loading?: boolean
  onAction: (id: string) => void
}) {
  const { t } = useLanguage()

  return (
    <DashboardWidgetShell
      widgetId="link-suggestions"
      title={t('homeDashboard.widgets.link-suggestions')}
    >
      {loading ? (
        <DashboardRowsSkeleton rows={2} />
      ) : paths.length === 0 ? (
        <DashboardEmptyLine>{t('homeDashboard.linkSuggestionsEmpty')}</DashboardEmptyLine>
      ) : (
        <ul className="divide-y divide-border">
          {paths.map((p) => (
            <li key={p.id} className="py-0.5">
              <button type="button" onClick={() => onAction(p.id)} className={dashboardRowClass}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-foreground">
                    {p.title}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {p.description}
                  </span>
                </span>
                {p.score ? (
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {p.score}%
                  </span>
                ) : null}
                <span className="hidden shrink-0 text-xs text-foreground group-hover/row:inline group-focus-visible/row:inline [@media(hover:none)]:inline">
                  {t('homeDashboard.pathActions.addLink')} →
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidgetShell>
  )
}

export function DashboardBridgesWidget({
  suggestions,
  loading,
  actingKey,
  onCreate,
  onDismiss,
}: {
  suggestions: Array<{
    clusterAId: number
    clusterBId: number
    clusterAName: string
    clusterBName: string
    suggestedTitle: string
    justification: string
  }>
  loading?: boolean
  actingKey?: string | null
  onCreate: (s: {
    clusterAId: number
    clusterBId: number
    clusterAName: string
    clusterBName: string
    suggestedTitle: string
    suggestedContent: string
    justification: string
  }) => void
  onDismiss: (s: { clusterAId: number; clusterBId: number }) => void
}) {
  const { t } = useLanguage()

  return (
    <DashboardWidgetShell widgetId="bridges" title={t('homeDashboard.widgets.bridges')}>
      {loading ? (
        <DashboardRowsSkeleton rows={2} />
      ) : suggestions.length === 0 ? (
        <DashboardEmptyLine>{t('homeDashboard.bridgesEmpty')}</DashboardEmptyLine>
      ) : (
        <ul className="divide-y divide-border">
          {suggestions.slice(0, 3).map((s) => {
            const key = `${s.clusterAId}-${s.clusterBId}`
            const busy = actingKey === key
            return (
              <li key={key} className="flex items-start gap-3 py-3 first:pt-1">
                <GitBranch
                  size={15}
                  className="mt-0.5 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-foreground">{s.suggestedTitle}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t('homeDashboard.suggestedBridge', {
                      clusterA: s.clusterAName,
                      clusterB: s.clusterBName,
                    })}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {s.justification}
                  </p>
                  <div className="mt-2 flex gap-1 -ms-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => onCreate({ ...s, suggestedContent: s.justification })}
                      className="text-ai hover:bg-ai-soft hover:text-ai"
                    >
                      {busy ? <Loader2 className="animate-spin" /> : null}
                      {t('homeDashboard.createBridgeNote')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => onDismiss(s)}
                      className="text-muted-foreground"
                    >
                      {t('homeDashboard.dismiss')}
                    </Button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </DashboardWidgetShell>
  )
}
