import type { ReactNode, SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Settings layout primitives.
 * A group = serif title (22 px) + one line of explanation, then its rows on a white
 * `rounded-2xl` card laid on the paper canvas, separated by inset hairlines (iOS / Linear).
 */
export function SettingsGroup({
  title,
  description,
  actions,
  children,
  className,
  id,
  bare = false,
  tone = 'default',
}: {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  id?: string
  /** Render the children as is, without the white card (previews, plan grids, custom cards). */
  bare?: boolean
  /** `danger`: card outlined in destructive/30 (irreversible actions). */
  tone?: 'default' | 'danger'
}) {
  return (
    <section id={id} className={cn('scroll-mt-6', className)}>
      {(title || actions) && (
        <div className="mb-3.5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 basis-64">
            {title ? (
              <h2
                className={cn(
                  'font-serif text-[22px] font-normal leading-[1.2] tracking-[-0.01em]',
                  tone === 'danger' ? 'text-destructive' : 'text-foreground',
                )}
              >
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-1 max-w-[62ch] text-[13px] leading-relaxed text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
        </div>
      )}
      {bare ? children : <SettingsCard tone={tone}>{children}</SettingsCard>}
    </section>
  )
}

/** White card with inset hairlines between its rows. */
export function SettingsCard({
  children,
  tone = 'default',
  className,
}: {
  children: ReactNode
  tone?: 'default' | 'danger'
  className?: string
}) {
  return (
    <div
      className={cn(
        'divide-y divide-border rounded-2xl border bg-card px-4 sm:px-5',
        tone === 'danger' ? 'border-destructive/30' : 'border-border',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** One setting: label + description at the start, control at the end. Stacks on narrow screens when `stack`. */
export function SettingsRow({
  label,
  description,
  control,
  htmlFor,
  stack = false,
  children,
  className,
}: {
  label: ReactNode
  description?: ReactNode
  control?: ReactNode
  htmlFor?: string
  /** Put the control under the text on small screens (wide controls: selects, inputs). */
  stack?: boolean
  /** Extra content under the row (hints, expanded panels). */
  children?: ReactNode
  className?: string
}) {
  const Label = htmlFor ? 'label' : 'div'
  return (
    <div className={cn('py-3.5', className)}>
      <div
        className={cn(
          'flex gap-x-6 gap-y-2.5',
          stack
            ? 'flex-col sm:flex-row sm:items-center sm:justify-between'
            : 'items-center justify-between',
        )}
      >
        <div className="min-w-0 flex-1">
          <Label htmlFor={htmlFor} className="block text-sm font-medium text-foreground">
            {label}
          </Label>
          {description ? (
            <div className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
              {description}
            </div>
          ) : null}
        </div>
        {control ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{control}</div>
        ) : null}
      </div>
      {children}
    </div>
  )
}

export const settingsFieldClass =
  'h-8 rounded-lg border border-border bg-background px-2.5 text-[13px] text-foreground transition-colors duration-150 ease-out placeholder:text-muted-foreground hover:border-input/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50'

/** Compact native select styled for settings rows. */
export function SettingsSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn('relative inline-flex w-full sm:w-60', className)}>
      <select
        {...props}
        className={cn(settingsFieldClass, 'w-full cursor-pointer appearance-none truncate pe-8')}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute end-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}

type SettingsPillTone = 'neutral' | 'success' | 'warning' | 'destructive' | 'ai'

/** State pill (« pastille »): rounded, tinted with the state colour, optional leading dot. */
export function SettingsPill({
  children,
  tone = 'neutral',
  dot = false,
  className,
}: {
  children: ReactNode
  tone?: SettingsPillTone
  dot?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
        tone === 'neutral' && 'bg-muted text-muted-foreground',
        tone === 'success' && 'bg-success/10 text-success',
        tone === 'warning' && 'bg-warning/10 text-warning',
        tone === 'destructive' && 'bg-destructive/10 text-destructive',
        tone === 'ai' && 'bg-ai-soft text-ai',
        className,
      )}
    >
      {dot ? <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" /> : null}
      {children}
    </span>
  )
}
