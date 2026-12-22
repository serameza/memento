'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { toggleReminderDone } from '@/app/actions/notes'
import { ArrowRight, Check, Wand2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { localeForLanguage } from '@/components/dashboard-today-format'
import { RevisionHeatmap } from '@/components/flashcards/revision-heatmap'
import {
  DashboardSection,
  DashboardSectionLink,
  DashboardRowsSkeleton,
  dashboardRowClass,
  dashboardRuledRowClass,
  LinkArrow,
} from '@/components/dashboard-widget-title-row'
import { pathNoteTitle } from '@/lib/dashboard/path-title'
import type { DashboardWidgetId } from '@/lib/dashboard/layout'

interface DashboardWidgetShellProps {
  widgetId: DashboardWidgetId
  title: string
  meta?: React.ReactNode
  children: React.ReactNode
  compact?: boolean
  headerActions?: React.ReactNode
}

/** A catalogue module: a titled section separated by space, never a grey card. */
export function DashboardWidgetShell({
  widgetId,
  title,
  meta,
  children,
  headerActions,
}: DashboardWidgetShellProps) {
  return (
    <DashboardSection widgetId={widgetId} title={title} meta={meta} actions={headerActions}>
      {children}
    </DashboardSection>
  )
}

/** Quiet one-line empty state. */
export function DashboardEmptyLine({
  children,
  action,
}: {
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <div className="py-1">
      <p className="text-[13px] leading-relaxed text-muted-foreground">{children}</p>
      {action ? <div className="mt-1.5 -ms-1.5">{action}</div> : null}
    </div>
  )
}

/** Large tabular figure with its label underneath. */
function DashboardFigure({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="min-w-0">
      <p className="font-serif text-[28px] font-normal leading-none text-foreground tabular-nums">
        {value}
      </p>
      <p className="mt-1.5 truncate text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

function inboxDisplayTitle(
  note: { title: string | null; excerpt?: string },
  fallback: string,
): string {
  const titled = note.title?.trim()
  if (titled) return titled
  const excerpt = note.excerpt?.trim()
  if (!excerpt) return fallback
  return excerpt.length > 80 ? `${excerpt.slice(0, 80).trim()}…` : excerpt
}

export function DashboardInboxWidget({
  count,
  notes,
  loading,
  onOpen,
  onSelect,
  formatRelativeTime,
  formatWhen,
  onOrganize,
}: {
  count: number
  notes: Array<{
    id: string
    title: string | null
    excerpt?: string
    notebookId: string | null
    updatedAt?: string
  }>
  loading: boolean
  onOpen: () => void
  onSelect: (id: string, notebookId: string | null) => void
  formatRelativeTime?: (date: string) => string
  /** Compact moment for the mono column ("9:12", "yesterday", "Mon."). */
  formatWhen?: (date: string) => string
  /** "Suggest a tidy-up": opens the existing AI organiser. */
  onOrganize?: () => void
}) {
  const { t, language } = useLanguage()
  const untitled = t('homeDashboard.untitled')
  const when = formatWhen ?? formatRelativeTime
  return (
    <DashboardWidgetShell
      widgetId="inbox"
      title={t('todayView.inboxTitle')}
      meta={!loading && count > 0 ? count.toLocaleString(localeForLanguage(language)) : null}
      headerActions={
        !loading && notes.length > 0 ? (
          <DashboardSectionLink onClick={onOpen}>
            {t('todayView.open')} <LinkArrow />
          </DashboardSectionLink>
        ) : undefined
      }
    >
      {loading ? (
        <DashboardRowsSkeleton rows={3} />
      ) : notes.length === 0 ? (
        <div className="flex items-center gap-2 py-1 text-[13px] text-muted-foreground">
          <Check size={14} className="shrink-0 text-faint-foreground" aria-hidden />
          {t('homeDashboard.inboxEmpty')}
        </div>
      ) : (
        <>
          <ul className="border-b border-border">
            {notes.slice(0, 3).map((note) => (
              <li key={note.id}>
                <button
                  type="button"
                  onClick={() => onSelect(note.id, note.notebookId)}
                  className={dashboardRuledRowClass}
                >
                  <span className="w-[68px] shrink-0 whitespace-nowrap pt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                    {note.updatedAt && when ? when(note.updatedAt) : ''}
                  </span>
                  <span className="min-w-0 flex-1 text-sm text-foreground transition-colors duration-150 group-hover/row:text-primary line-clamp-2">
                    {inboxDisplayTitle(note, untitled)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {onOrganize ? (
            <Button variant="ai" size="sm" onClick={onOrganize} className="mt-3 h-8 px-3">
              <Wand2 />
              {t('todayView.organizeInbox')}
            </Button>
          ) : null}
        </>
      )}
    </DashboardWidgetShell>
  )
}

export function DashboardRevisionWidget({
  dueCount,
  loading,
  onOpen,
}: {
  dueCount: number
  loading: boolean
  onOpen: () => void
}) {
  const { t } = useLanguage()
  return (
    <DashboardWidgetShell
      widgetId="revision"
      title={t('homeDashboard.widgets.revision')}
      headerActions={
        <DashboardSectionLink onClick={onOpen}>
          {t('homeDashboard.widgetOpen')}
        </DashboardSectionLink>
      }
    >
      {loading ? (
        <DashboardRowsSkeleton rows={1} />
      ) : (
        <button
          type="button"
          onClick={onOpen}
          className="block rounded-md text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <DashboardFigure value={dueCount} label={t('homeDashboard.cardsDue')} />
        </button>
      )}
    </DashboardWidgetShell>
  )
}

export function DashboardStatsWidget({
  clusterCount,
  bridgeCount,
  noteCount,
  loading,
  onOpen,
}: {
  clusterCount: number
  bridgeCount: number
  noteCount: number
  loading: boolean
  onOpen: () => void
}) {
  const { t } = useLanguage()
  return (
    <DashboardWidgetShell
      widgetId="stats"
      title={t('homeDashboard.widgets.stats')}
      headerActions={
        <DashboardSectionLink onClick={onOpen}>
          {t('homeDashboard.widgetOpen')}
        </DashboardSectionLink>
      }
    >
      {loading ? (
        <DashboardRowsSkeleton rows={1} />
      ) : (
        <div className="grid grid-cols-3 gap-4 pt-1">
          <DashboardFigure value={clusterCount} label={t('homeDashboard.themes')} />
          <DashboardFigure value={bridgeCount} label={t('homeDashboard.widgetStatsBridges')} />
          <DashboardFigure value={noteCount} label={t('homeDashboard.widgetStatsNotes')} />
        </div>
      )}
    </DashboardWidgetShell>
  )
}

export function DashboardAgentActivityWidget({
  actions,
  loading,
  onOpen,
}: {
  actions: { id: string; agentName: string; result: string | null; createdAt: string }[]
  loading: boolean
  onOpen: () => void
}) {
  const { t } = useLanguage()
  return (
    <DashboardWidgetShell
      widgetId="agent-activity"
      title={t('homeDashboard.widgets.agent-activity')}
    >
      {loading ? (
        <DashboardRowsSkeleton rows={2} />
      ) : actions.length === 0 ? (
        <DashboardEmptyLine>{t('homeDashboard.widgetAgentActivityEmpty')}</DashboardEmptyLine>
      ) : (
        <ul>
          {actions.slice(0, 3).map((a) => (
            <li key={a.id}>
              <button type="button" onClick={onOpen} className={dashboardRowClass}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-foreground">
                    {a.agentName}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {(a.result || t('homeDashboard.intelAgentNoResult')).slice(0, 120)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidgetShell>
  )
}

export function DashboardGmailWidget({
  connected,
  recentCaptures,
  loading,
  onOpen,
}: {
  connected: boolean
  recentCaptures: number
  loading: boolean
  onOpen: () => void
}) {
  const { t } = useLanguage()
  return (
    <DashboardWidgetShell widgetId="gmail" title={t('homeDashboard.gmailCaptures')}>
      {loading ? (
        <DashboardRowsSkeleton rows={1} />
      ) : connected ? (
        <button type="button" onClick={onOpen} className={dashboardRowClass}>
          <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
            {t('homeDashboard.gmailRecent', { count: recentCaptures })}
          </span>
          <ArrowRight
            size={14}
            className="shrink-0 text-faint-foreground rtl:rotate-180"
            aria-hidden
          />
        </button>
      ) : (
        <DashboardEmptyLine
          action={
            <DashboardSectionLink onClick={onOpen}>
              {t('homeDashboard.gmailConnect')} <ArrowRight size={12} className="rtl:rotate-180" />
            </DashboardSectionLink>
          }
        >
          {t('homeDashboard.widgetDescriptions.gmail')}
        </DashboardEmptyLine>
      )}
    </DashboardWidgetShell>
  )
}

export function DashboardPinnedWidget({
  notes,
  loading,
  onSelect,
  formatRelativeTime,
}: {
  notes: {
    id: string
    title: string | null
    excerpt?: string
    notebookId: string | null
    updatedAt?: string
    notebook?: { name: string; color: string | null } | null
  }[]
  loading: boolean
  onSelect: (id: string, notebookId: string | null) => void
  formatRelativeTime?: (date: string) => string
}) {
  const { t } = useLanguage()
  const untitled = t('homeDashboard.untitled')
  return (
    <DashboardWidgetShell widgetId="pinned" title={t('homeDashboard.widgets.pinned')}>
      {loading ? (
        <DashboardRowsSkeleton rows={2} />
      ) : notes.length === 0 ? (
        <DashboardEmptyLine>{t('homeDashboard.widgetPinnedEmpty')}</DashboardEmptyLine>
      ) : (
        <ul>
          {notes.map((n) => {
            const displayTitle = pathNoteTitle(n.title, n.excerpt) || untitled
            const notebookName = n.notebook?.name || t('homeDashboard.pinnedNoNotebook')
            // The notebook's own colour (user data); no notebook: neutral.
            const notebookColor = n.notebook?.color || 'var(--border)'
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => onSelect(n.id, n.notebookId)}
                  className={dashboardRowClass}
                >
                  <span
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: notebookColor }}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] text-foreground">
                      {displayTitle}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {notebookName}
                      {n.updatedAt && formatRelativeTime
                        ? ` · ${formatRelativeTime(n.updatedAt)}`
                        : ''}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </DashboardWidgetShell>
  )
}

export function DashboardActivityWidget({
  data,
  loading,
}: {
  data: { date: string; count: number }[]
  loading: boolean
}) {
  const { t } = useLanguage()
  const hasActivity = data.some((d) => d.count > 0)
  return (
    <DashboardWidgetShell widgetId="activity" title={t('homeDashboard.widgets.activity')}>
      {loading ? (
        <div
          className="h-24 animate-pulse rounded-md bg-muted motion-reduce:animate-none"
          aria-hidden
        />
      ) : !hasActivity ? (
        <DashboardEmptyLine>{t('homeDashboard.activityEmptyHint')}</DashboardEmptyLine>
      ) : (
        <RevisionHeatmap data={data} kind="edits" />
      )}
    </DashboardWidgetShell>
  )
}

export function DashboardFlashcardsProgressWidget({
  retentionRate,
  streak,
  totalCards,
  dueCount = 0,
  loading,
  onOpen,
  lastDays,
}: {
  retentionRate: number
  streak: number
  totalCards: number
  dueCount?: number
  loading?: boolean
  onOpen: () => void
  /** Reviews per day over the last 7 days, oldest first (today last). Real data or nothing. */
  lastDays?: number[] | null
}) {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)
  const retention = Math.max(0, Math.min(100, Math.round(retentionRate)))
  const empty = totalCards === 0 && dueCount === 0
  const days = lastDays && lastDays.length === 7 ? lastDays : null
  const maxDay = days ? Math.max(...days, 1) : 1
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(retention / 100)

  return (
    <section
      aria-labelledby="dashboard-revision-title"
      className="group/section flex min-w-0 flex-col gap-4"
    >
      <h2 id="dashboard-revision-title" className="text-[15px] font-semibold text-foreground">
        {t('todayView.revisionTitle')}
      </h2>
      {loading ? (
        <div className="space-y-4" aria-hidden>
          <div className="flex items-end gap-6">
            <div className="h-11 w-14 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            <div className="h-7 w-14 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            <div className="h-7 w-10 animate-pulse rounded bg-muted motion-reduce:animate-none" />
          </div>
          <div className="h-[22px] animate-pulse rounded bg-muted motion-reduce:animate-none" />
        </div>
      ) : empty ? (
        <DashboardEmptyLine
          action={
            <DashboardSectionLink onClick={onOpen}>
              {t('homeDashboard.flashEmptyCta')} <LinkArrow />
            </DashboardSectionLink>
          }
        >
          {t('homeDashboard.flashEmptyHint')}
        </DashboardEmptyLine>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <div>
              <span className="block font-serif text-[44px] leading-none tabular-nums text-foreground">
                {dueCount.toLocaleString(locale)}
              </span>
              <span className="text-xs text-muted-foreground">{t('todayView.cardsToday')}</span>
            </div>
            <div>
              <span className="block font-serif text-[28px] leading-none tabular-nums text-foreground">
                {percent}
              </span>
              <span className="text-xs text-muted-foreground">{t('todayView.retained')}</span>
            </div>
            <div>
              <span className="block font-serif text-[28px] leading-none tabular-nums text-foreground">
                {t('todayView.streakDays', { count: streak.toLocaleString(locale) })}
              </span>
              <span className="text-xs text-muted-foreground">{t('todayView.inARow')}</span>
            </div>
          </div>
          {days ? (
            <div
              className="flex gap-1"
              role="img"
              aria-label={t('todayView.last7Days', {
                count: days.reduce((a, b) => a + b, 0).toLocaleString(locale),
              })}
            >
              {days.map((count, i) => {
                const today = i === days.length - 1
                const level = count === 0 ? 0 : count / maxDay
                return (
                  <span
                    key={i}
                    className={cn(
                      'h-[22px] flex-1 rounded-[4px]',
                      today && count === 0
                        ? 'border-[1.5px] border-dashed border-primary/70'
                        : count === 0
                          ? 'bg-muted'
                          : 'bg-primary',
                    )}
                    style={count > 0 ? { opacity: 0.35 + level * 0.65 } : undefined}
                  />
                )
              })}
            </div>
          ) : null}
          <Button onClick={onOpen} className="h-10 w-full rounded-full">
            {dueCount > 0 ? t('todayView.reviewNow') : t('homeDashboard.flashOpenCta')}
          </Button>
        </>
      )}
    </section>
  )
}

/**
 * "Reminders" : the next reminders with a real checkbox (`toggleReminderDone`, the same action
 * as the reminders list). A ticked reminder stays in place, struck through, so it can be undone.
 */
export function DashboardRemindersWidget({
  reminders,
  loading,
  onSelect,
  onSeeAll,
  formatWhen,
  isToday,
}: {
  reminders: { id: string; title: string; reminder: string | null; notebookId: string | null }[]
  loading: boolean
  onSelect: (id: string, notebookId: string | null) => void
  onSeeAll: () => void
  formatWhen: (date: string) => string
  isToday: (date: string) => boolean
}) {
  const { t } = useLanguage()
  const [done, setDone] = useState<Set<string>>(() => new Set())
  const [pending, setPending] = useState<string | null>(null)

  const toggle = async (id: string) => {
    const next = !done.has(id)
    setPending(id)
    setDone((prev) => {
      const s = new Set(prev)
      if (next) s.add(id)
      else s.delete(id)
      return s
    })
    const res = await toggleReminderDone(id, next).catch(() => ({ error: 'failed' }))
    if (res && 'error' in res && res.error) {
      setDone((prev) => {
        const s = new Set(prev)
        if (next) s.delete(id)
        else s.add(id)
        return s
      })
      toast.error(t('homeDashboard.captureError'))
    }
    setPending(null)
  }

  return (
    <DashboardWidgetShell
      widgetId="reminders"
      title={t('homeDashboard.reminders')}
      headerActions={
        !loading && reminders.length > 0 ? (
          <DashboardSectionLink onClick={onSeeAll}>
            {t('todayView.seeAll')} <LinkArrow />
          </DashboardSectionLink>
        ) : undefined
      }
    >
      {loading ? (
        <DashboardRowsSkeleton rows={2} />
      ) : reminders.length === 0 ? (
        <DashboardEmptyLine
          action={
            <DashboardSectionLink onClick={onSeeAll}>
              {t('homeDashboard.remindersOpenAll')}
            </DashboardSectionLink>
          }
        >
          {t('homeDashboard.remindersEmpty')}
        </DashboardEmptyLine>
      ) : (
        <ul className="border-b border-border">
          {reminders.slice(0, 4).map((r) => {
            const checked = done.has(r.id)
            const inputId = `dashboard-reminder-${r.id}`
            return (
              <li
                key={r.id}
                className="group/row flex items-center gap-3 border-t border-border py-3"
              >
                <input
                  id={inputId}
                  type="checkbox"
                  checked={checked}
                  disabled={pending === r.id}
                  onChange={() => {
                    void toggle(r.id)
                  }}
                  className="size-[18px] shrink-0 cursor-pointer accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  aria-label={t('todayView.reminderDone', {
                    title: r.title || t('homeDashboard.untitled'),
                  })}
                />
                <button
                  type="button"
                  onClick={() => onSelect(r.id, r.notebookId)}
                  className={cn(
                    'min-w-0 flex-1 truncate rounded-sm text-start text-sm transition-colors duration-150 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    checked
                      ? 'text-muted-foreground line-through decoration-muted-foreground/60'
                      : 'text-foreground',
                  )}
                >
                  {r.title || t('homeDashboard.untitled')}
                </button>
                {r.reminder ? (
                  <span
                    className={cn(
                      'shrink-0 font-mono text-xs tabular-nums',
                      isToday(r.reminder) && !checked ? 'text-primary' : 'text-muted-foreground',
                    )}
                  >
                    {formatWhen(r.reminder)}
                  </span>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </DashboardWidgetShell>
  )
}
