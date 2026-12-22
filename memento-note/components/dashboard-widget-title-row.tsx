'use client'

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { DashboardWidgetHelp } from '@/components/dashboard-widget-help'
import type { DashboardWidgetId } from '@/lib/dashboard/layout'

interface DashboardWidgetTitleRowProps {
  widgetId: DashboardWidgetId
  title: string
  /** Optional figure next to the title (count, total). */
  meta?: ReactNode
  actions?: ReactNode
  className?: string
  wrapTitle?: boolean
}

/** Section title of the "Today" briefing: 15 px title, "· meta" inline, actions at the end. */
function DashboardWidgetTitleRow({
  widgetId,
  title,
  meta,
  actions,
  className = 'mb-3',
  wrapTitle,
}: DashboardWidgetTitleRowProps) {
  return (
    <div className={cn('flex min-h-7 items-center justify-between gap-2', className)}>
      <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
        <h2
          className={cn(
            'text-[15px] font-semibold text-foreground',
            wrapTitle ? 'leading-tight whitespace-normal' : 'line-clamp-2 leading-snug',
          )}
        >
          {title}
          {meta != null && meta !== false ? (
            <span className="font-normal tabular-nums text-muted-foreground"> · {meta}</span>
          ) : null}
        </h2>
        <DashboardWidgetHelp widgetId={widgetId} className="-my-1 self-center" />
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1 -me-1.5">{actions}</div> : null}
    </div>
  )
}

/** A dashboard module: spacing and a title, never a box. */
export function DashboardSection({
  widgetId,
  title,
  meta,
  actions,
  children,
  className,
}: {
  widgetId: DashboardWidgetId
  title: string
  meta?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('group/section min-w-0', className)} aria-label={title}>
      <DashboardWidgetTitleRow
        widgetId={widgetId}
        title={title}
        meta={meta}
        actions={actions}
        className="mb-3"
      />
      {children}
    </section>
  )
}

/** Quiet text link used in section headers and footers ("Full view →", "Open →"). */
export function DashboardSectionLink({
  children,
  onClick,
  className,
}: {
  children: ReactNode
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[13px] text-muted-foreground transition-colors duration-150 ease-out hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Discreet loading lines for list modules. */
export function DashboardRowsSkeleton({
  rows = 3,
  className,
}: {
  rows?: number
  className?: string
}) {
  return (
    <div className={cn('space-y-3 py-1', className)} aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div
            className="h-3 flex-1 animate-pulse rounded bg-muted motion-reduce:animate-none"
            style={{ maxWidth: `${88 - i * 14}%` }}
          />
          <div className="h-3 w-10 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  )
}

/** Shared row style: a 1-line list item that highlights on hover, no card. */
export const dashboardRowClass =
  'group/row -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-start transition-colors duration-150 ease-out hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none'

/** Ruled list row ("To sort", "Reminders"): a 1 px rule above; close the list with `border-b` on the `<ul>`. */
export const dashboardRuledRowClass =
  'group/row flex w-full items-start gap-3 border-t border-border py-3 text-start transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none'

/** Arrow that follows section links: flips in RTL. */
export function LinkArrow() {
  return (
    <span aria-hidden className="inline-block rtl:-scale-x-100">
      →
    </span>
  )
}
