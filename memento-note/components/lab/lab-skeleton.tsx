'use client'

import { useLanguage } from '@/lib/i18n'

export function LabSkeleton() {
  const { t } = useLanguage()
  return (
    <div
      className="relative h-full w-full flex-1 overflow-hidden bg-surface-subtle bg-[radial-gradient(var(--border)_1px,transparent_1.2px)] [background-size:22px_22px]"
      aria-busy="true"
    >
      {/* Toolbar placeholder (top centre, like the canvas toolbar) */}
      <div className="absolute start-1/2 top-4 flex -translate-x-1/2 gap-1 rounded-full border border-border bg-card p-1 shadow-warm rtl:translate-x-1/2">
        {Array.from({ length: 9 }).map((_, i) => (
          <div
            key={i}
            className="size-8 animate-pulse rounded-full bg-muted motion-reduce:animate-none"
          />
        ))}
      </div>

      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="size-5 animate-spin rounded-full border-2 border-border border-t-foreground motion-reduce:animate-none" />
          <div>
            <p className="text-sm font-medium text-foreground">{t('lab.initializing')}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">{t('lab.loadingIdeas')}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
