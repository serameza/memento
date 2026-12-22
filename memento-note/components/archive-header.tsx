'use client'

import type { ReactNode } from 'react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { VIEW_COLUMN_CLASS, VIEW_FRAME_CLASS, VIEW_TOP_CLASS } from '@/components/view-header'

/**
 * Editorial header of the "set aside" views (Archives, Corbeille):
 * large serif title, one serif sentence that tells what the view holds, optional mono meta.
 * Same rhythm as the notebook header in `home-client.tsx` (px-5 / sm:px-8 / md:px-14, 820 px column).
 */
export function PaperViewHeader({
  title,
  lede,
  meta,
  actions,
  children,
  className,
}: {
  title: ReactNode
  lede?: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  /** Row under the lede: filters, search. */
  children?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('shrink-0', VIEW_FRAME_CLASS, VIEW_TOP_CLASS, className)}>
      <div className={VIEW_COLUMN_CLASS.reading}>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <h1
            className="min-w-0 break-words font-serif text-[44px] font-normal leading-[1.02] tracking-[-0.025em] text-foreground [overflow-wrap:anywhere] sm:text-[56px]"
            dir="auto"
          >
            {title}
          </h1>
          {actions ? (
            <div className="mb-1.5 flex shrink-0 items-center gap-2">{actions}</div>
          ) : null}
        </div>
        {lede ? (
          <p
            className="mt-2.5 max-w-[640px] font-serif text-[20px] leading-[1.45] text-body-ink md:text-[23px]"
            dir="auto"
          >
            {lede}
          </p>
        ) : null}
        {meta ? (
          <p
            className="mt-2.5 font-mono text-xs tabular-nums text-muted-foreground"
            aria-live="polite"
          >
            {meta}
          </p>
        ) : null}
        {children ? <div className="mt-8">{children}</div> : null}
      </div>
    </header>
  )
}

export function ArchiveHeader({ count }: { count: number }) {
  const { t } = useLanguage()
  const lede =
    count === 0
      ? t('appViews.archive.ledeEmpty')
      : count === 1
        ? t('appViews.archive.ledeOne')
        : t('appViews.archive.ledeMany', { count })

  return <PaperViewHeader title={t('nav.archive')} lede={lede} />
}
