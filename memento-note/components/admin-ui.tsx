import type { ReactNode, TableHTMLAttributes } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { settingsFieldClass } from '@/components/settings/settings-rows'

/**
 * Admin building blocks, admin only.
 * Forms reuse the settings primitives (`SettingsGroup`, `SettingsRow`, `SettingsPill`…);
 * this file adds the page frame, the editorial header, big figures and table classes.
 */

/** Page column inside the admin canvas. */
export function AdminPage({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'mx-auto w-full max-w-[1120px] px-5 pb-24 pt-6 sm:px-8 sm:pt-10 lg:px-14 lg:pt-11',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Serif title (56 px, weight 400) + serif intro sentence composed from real data. */
export function AdminHeader({
  title,
  intro,
  meta,
  actions,
  back,
  className,
}: {
  title: ReactNode
  intro?: ReactNode
  /** Small line under the intro: state pills, sync date… */
  meta?: ReactNode
  actions?: ReactNode
  back?: { href: string; label: string }
  className?: string
}) {
  return (
    <header className={cn('mb-10 md:mb-12', className)}>
      {back ? (
        <Link
          href={back.href}
          className="mb-5 inline-flex items-center gap-1.5 rounded-md text-[13px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft size={14} aria-hidden className="rtl:-scale-x-100" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="min-w-0 max-w-[780px] flex-1 basis-80">
          <h1 className="break-words font-serif text-[44px] font-normal leading-[1.02] tracking-[-0.025em] text-foreground [overflow-wrap:anywhere] sm:text-[56px]">
            {title}
          </h1>
          {intro ? (
            <p className="mt-3 font-serif text-[20px] leading-[1.45] text-body-ink md:mt-4 md:text-[23px]">
              {intro}
            </p>
          ) : null}
          {meta ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
              {meta}
            </div>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </header>
  )
}

type AdminFigure = { key: string; value: ReactNode; label: ReactNode; hint?: ReactNode }

/** A row of big serif figures with their label, between two hairlines. No cards. */
export function AdminFigures({ items, className }: { items: AdminFigure[]; className?: string }) {
  return (
    <dl
      className={cn(
        'grid grid-cols-2 gap-x-6 gap-y-7 border-y border-border py-6 sm:grid-cols-3 md:py-7',
        items.length >= 5 ? 'lg:grid-cols-6' : items.length === 4 ? 'lg:grid-cols-4' : '',
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.key} className="flex min-w-0 flex-col-reverse justify-end">
          {item.hint ? <dd className="mt-1 text-xs text-muted-foreground">{item.hint}</dd> : null}
          <dt className="mt-2 text-[13px] leading-snug text-muted-foreground">{item.label}</dt>
          <dd className="truncate font-serif text-[36px] leading-none tabular-nums text-foreground md:text-[40px]">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** White card holding a table; rows are separated by hairlines. */
export function AdminTable({
  children,
  className,
  tableClassName,
  ...props
}: TableHTMLAttributes<HTMLTableElement> & { tableClassName?: string }) {
  return (
    <div className={cn('overflow-x-auto rounded-2xl border border-border bg-card', className)}>
      <table
        {...props}
        className={cn('w-full border-collapse text-start text-[13px]', tableClassName)}
      >
        {children}
      </table>
    </div>
  )
}

/** Table header cell: 12 px, grey, no fill. */
export const adminTh =
  'h-10 whitespace-nowrap px-4 text-start align-middle text-xs font-medium text-muted-foreground'
/** Table body cell. */
export const adminTd = 'px-4 py-3 align-middle'
/** Body row: hairline on top, soft hover, `group` for revealed actions. */
export const adminTr =
  'group border-t border-border transition-colors duration-150 hover:bg-surface-subtle/70 motion-reduce:transition-none'
/** Numbers, dates, ids. */
export const adminMono = 'font-mono text-xs tabular-nums text-muted-foreground'
/** Buttons at the end of a row, always visible. */
export const adminRowActions = 'flex items-center justify-end gap-0.5'
/** Square icon button used in rows. Always pair with aria-label + title. */
export const adminIconButton =
  'inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50'

/** Thin pill link (shortcuts, secondary navigation). */
export const adminPillLink =
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-[13px] text-foreground/85 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Toggle pill (multi-select chips). */
export const adminChip = (active: boolean) =>
  cn(
    'inline-flex h-7 items-center rounded-full border px-3 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none',
    active
      ? 'border-foreground bg-foreground text-background'
      : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground',
  )

/** Full-width text field (settings field look). */
export const adminInputClass = cn(settingsFieldClass, 'w-full')

/** Stacked field inside a settings card: label above, control below, optional hint. */
export function AdminField({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: ReactNode
  htmlFor?: string
  hint?: ReactNode
  children: ReactNode
  className?: string
}) {
  const Label = htmlFor ? 'label' : 'div'
  return (
    <div className={cn('py-3.5', className)}>
      <Label htmlFor={htmlFor} className="block text-sm font-medium text-foreground">
        {label}
      </Label>
      <div className="mt-2">{children}</div>
      {hint ? (
        <div className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{hint}</div>
      ) : null}
    </div>
  )
}

/** Choose the "one" / "other" (and optional "zero") variant of a key. */
export function countLabel(
  t: (key: string, params?: Record<string, string | number>) => string,
  base: string,
  count: number,
  format: (n: number) => string = String,
  params: Record<string, string | number> = {},
): string {
  if (count === 0) {
    const zero = t(`${base}Zero`, params)
    if (zero !== `${base}Zero`) return zero
  }
  return t(count === 1 ? `${base}One` : `${base}Other`, { count: format(count), ...params })
}
