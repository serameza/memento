import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Page templates of the canvas. Two widths only:
 * - `wide`: Aujourd'hui, galleries, boards;
 * - `reading`: lists and text (notebook list, archive, trash, settings, agents…).
 * Both share the same frame — same gutters, same maximum width, same left edge — so the title of
 * a view never jumps when the user changes page. The reading column is simply narrower, aligned on
 * that edge (on the right in RTL).
 */
type ViewWidth = 'wide' | 'reading'

/** Side gutters of every view (20 px phone, 32 px tablet, 56 px desktop). */
const VIEW_GUTTER_CLASS = 'px-5 sm:px-8 lg:px-14'
/** Space above the first line of every view. */
export const VIEW_TOP_CLASS = 'pt-6 sm:pt-10 lg:pt-11'
/** Frame shared by both templates. */
export const VIEW_FRAME_CLASS = cn('mx-auto w-full max-w-[1232px]', VIEW_GUTTER_CLASS)
/** Column width of each template, inside the frame. */
export const VIEW_COLUMN_CLASS: Record<ViewWidth, string> = {
  wide: 'w-full',
  reading: 'w-full max-w-[820px]',
}

/** The frame and its column: wrap the header and the body of a view with the same `width`. */
export function ViewFrame({
  width = 'reading',
  className,
  children,
}: {
  width?: ViewWidth
  /** Classes of the frame (vertical padding, gaps…). */
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn(VIEW_FRAME_CLASS, className)}>
      <div className={VIEW_COLUMN_CLASS[width]}>{children}</div>
    </div>
  )
}

/**
 * Shared header for the app's views.
 * Serif view title, optional muted subtitle, compact actions on the end side,
 * optional row below (segmented control, underline tabs, search…). Uses the page template.
 */
export function ViewHeader({
  title,
  description,
  actions,
  children,
  className,
  titleId,
  width = 'wide',
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  /** Row rendered under the title: tabs, filters, search. */
  children?: ReactNode
  className?: string
  titleId?: string
  /** Same value as the body of the view (`wide` by default: actions at the end of the frame). */
  width?: ViewWidth
}) {
  return (
    <header className={cn('shrink-0 pb-6 md:pb-8', VIEW_TOP_CLASS, className)}>
      <ViewFrame width={width}>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1
              id={titleId}
              dir="auto"
              className="break-words font-serif text-[44px] font-normal leading-[1.02] tracking-[-0.025em] text-foreground [overflow-wrap:anywhere] sm:text-[56px]"
            >
              {title}
            </h1>
            {description ? (
              <p className="mt-2.5 max-w-[640px] text-sm text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions ? (
            <div className="mb-1.5 flex shrink-0 items-center gap-1.5">{actions}</div>
          ) : null}
        </div>
        {children ? <div className="mt-6">{children}</div> : null}
      </ViewFrame>
    </header>
  )
}

/** Sober empty state: one sentence, one optional action. */
export function ViewEmpty({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-16 text-center', className)}>
      {icon ? <div className="mb-3 text-faint-foreground [&_svg]:size-5">{icon}</div> : null}
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export const viewTabClass = (active: boolean) =>
  cn(
    'relative -mb-px inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-[13px] font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-t-sm motion-reduce:transition-none',
    active
      ? 'border-foreground text-foreground'
      : 'border-transparent text-muted-foreground hover:text-foreground',
  )

/** Segmented control track + segment classes. */
export const segmentedTrackClass = 'inline-flex items-center gap-0.5 rounded-lg bg-muted p-0.5'
export const segmentClass = (active: boolean) =>
  cn(
    'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
    active
      ? 'bg-background text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
      : 'text-muted-foreground hover:text-foreground',
  )
