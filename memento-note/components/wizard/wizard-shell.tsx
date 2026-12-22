'use client'

import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import { useNotebooks } from '@/context/notebooks-context'
import { getNotebookHue } from '@/lib/theme/notebook-colors'

/**
 * Frame of the notebook assistants : white card, soft warm shadow,
 * a small kicker, a serif title and, when the assistant works on a notebook, its dot and name.
 * Bottom sheet on phones, centred card from `sm`.
 */
export const WIZARD_CARD_SHADOW =
  'shadow-[0_28px_70px_-24px_rgb(36_30_24/0.38),0_2px_8px_-2px_rgb(36_30_24/0.08)] dark:shadow-[0_28px_70px_-24px_rgb(0_0_0/0.75),0_2px_8px_-2px_rgb(0_0_0/0.4)]'

/** Field label used inside the assistants. */
export const wizardLabelClass = 'mb-2 block text-[13px] font-medium text-foreground'

/** Text field / select inside the assistants. */
export const wizardFieldClass =
  'h-10 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground outline-none transition-shadow placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring'

export function WizardShell({
  kicker,
  kickerAi = false,
  title,
  notebook,
  onClose,
  closeDisabled = false,
  closeOnBackdrop = true,
  children,
  footer,
  size = 'md',
  zClassName = 'z-[300]',
  bodyClassName,
  titleId,
}: {
  /** Small line above the title ("AI assistant", "Notebook"…). */
  kicker?: ReactNode
  /** Kicker in the AI colour, with the AI sparkle. */
  kickerAi?: boolean
  title: ReactNode
  /** Notebook the assistant works on: dot in its hue + name. */
  notebook?: { id: string; name: string } | null
  onClose: () => void
  closeDisabled?: boolean
  closeOnBackdrop?: boolean
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg'
  zClassName?: string
  bodyClassName?: string
  titleId?: string
}) {
  const { t } = useLanguage()
  const { notebooks } = useNotebooks()
  const full = notebook ? notebooks.find((nb) => nb.id === notebook.id) : undefined
  const hue = notebook ? getNotebookHue(full ?? { id: notebook.id }) : null

  return (
    <div
      className={cn(
        'fixed inset-0 flex items-end justify-center bg-black/35 dark:bg-black/60 sm:items-center sm:p-4',
        zClassName,
      )}
      onClick={closeOnBackdrop && !closeDisabled ? onClose : undefined}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[20px] border border-border bg-card text-card-foreground sm:max-h-[88vh] sm:rounded-[20px]',
          size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg',
          WIZARD_CARD_SHADOW,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="shrink-0 px-6 pb-4 pt-6 sm:px-7 sm:pt-7">
          {kicker ? (
            <p
              className={cn(
                'flex items-center gap-1.5 pe-10 text-xs font-medium',
                kickerAi ? 'text-ai' : 'text-muted-foreground',
              )}
            >
              {kickerAi && (
                <svg
                  aria-hidden
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                >
                  <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
                </svg>
              )}
              {kicker}
            </p>
          ) : null}
          <h2
            id={titleId}
            className="mt-1.5 pe-10 font-serif text-[28px] font-normal leading-[1.1] tracking-[-0.02em] text-foreground sm:text-[32px]"
            dir="auto"
          >
            {title}
          </h2>
          {notebook && hue ? (
            <p className="mt-2 flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground">
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-[3px]"
                style={{ background: hue.solid }}
              />
              <bdi className="truncate" dir="auto">
                {notebook.name}
              </bdi>
            </p>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            aria-label={t('general.close')}
            title={t('general.close')}
            className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <div
          className={cn('min-h-0 flex-1 overflow-y-auto px-6 pb-6 sm:px-7 sm:pb-7', bodyClassName)}
        >
          {children}
        </div>

        {footer ? (
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-subtle px-6 py-3.5 sm:px-7">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  )
}

/** Centered waiting state: spinner + one sentence in serif. */
export function WizardWaiting({
  label,
  ai = true,
  children,
}: {
  label: ReactNode
  ai?: boolean
  children?: ReactNode
}) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-4 py-14 text-center"
      aria-live="polite"
      aria-busy="true"
    >
      <span
        aria-hidden
        className={cn(
          'size-6 animate-spin rounded-full border-2 border-border motion-reduce:animate-none',
          ai ? 'border-t-ai' : 'border-t-foreground',
        )}
      />
      <p className="max-w-sm font-serif text-lg italic text-body-ink">{label}</p>
      {children}
    </div>
  )
}
