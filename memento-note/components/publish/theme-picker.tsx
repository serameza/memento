'use client'

import type { ReactNode } from 'react'
import { useLanguage } from '@/lib/i18n'
import { ARTICLE_THEMES, type ArticleTheme } from '@/lib/publish/article-types'
import { cn } from '@/lib/utils'

/** A tiny page drawn in the colours of the mood: not the app's palette, the palette of the published page. */
function Schematic({ theme }: { theme: ArticleTheme }) {
  const ink = '#1f1d1a'
  if (theme === 'magazine') {
    return (
      <svg viewBox="0 0 96 64" className="h-full w-full" aria-hidden>
        <rect width="96" height="64" fill="#fbfaf8" />
        <rect x="10" y="8" width="62" height="5" rx="1.5" fill={ink} />
        <rect x="10" y="16" width="44" height="5" rx="1.5" fill={ink} />
        <rect x="10" y="25" width="50" height="2" rx="1" fill={ink} opacity=".35" />
        <rect x="10" y="31" width="76" height="17" rx="1.5" fill="#d9cfc0" />
        <rect x="10" y="53" width="76" height="1.8" rx=".9" fill={ink} opacity=".3" />
        <rect x="10" y="58" width="58" height="1.8" rx=".9" fill={ink} opacity=".3" />
      </svg>
    )
  }
  if (theme === 'essay') {
    return (
      <svg viewBox="0 0 96 64" className="h-full w-full" aria-hidden>
        <rect width="96" height="64" fill="#f8f3e8" />
        <rect x="26" y="9" width="44" height="3.5" rx="1.2" fill={ink} opacity=".85" />
        <rect x="34" y="16" width="28" height="3.5" rx="1.2" fill={ink} opacity=".85" />
        <rect x="30" y="24" width="36" height="1.8" rx=".9" fill="#8b4a2b" opacity=".55" />
        <rect x="21" y="32" width="9" height="11" rx="1" fill="#8b4a2b" opacity=".75" />
        <rect x="33" y="32" width="42" height="1.8" rx=".9" fill={ink} opacity=".3" />
        <rect x="33" y="37" width="42" height="1.8" rx=".9" fill={ink} opacity=".3" />
        <rect x="33" y="42" width="30" height="1.8" rx=".9" fill={ink} opacity=".3" />
        <rect x="21" y="49" width="54" height="1.8" rx=".9" fill={ink} opacity=".3" />
        <rect x="21" y="54" width="46" height="1.8" rx=".9" fill={ink} opacity=".3" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 96 64" className="h-full w-full" aria-hidden>
      <rect width="96" height="64" fill="#ffffff" />
      <rect x="12" y="9" width="50" height="4.5" rx="1.5" fill={ink} />
      <rect x="12" y="17" width="64" height="2" rx="1" fill={ink} opacity=".35" />
      <rect x="12" y="26" width="72" height="1.8" rx=".9" fill={ink} opacity=".3" />
      <rect x="12" y="31" width="72" height="1.8" rx=".9" fill={ink} opacity=".3" />
      <rect x="12" y="36" width="52" height="1.8" rx=".9" fill={ink} opacity=".3" />
      <rect x="12" y="44" width="30" height="3" rx="1.2" fill={ink} opacity=".8" />
      <rect x="12" y="51" width="72" height="1.8" rx=".9" fill={ink} opacity=".3" />
      <rect x="12" y="56" width="44" height="1.8" rx=".9" fill={ink} opacity=".3" />
    </svg>
  )
}

const LABEL_KEYS: Record<ArticleTheme, { name: string; desc: string }> = {
  note: { name: 'publishDialog.themeNote', desc: 'publishDialog.themeNoteDesc' },
  magazine: { name: 'publishDialog.themeMagazine', desc: 'publishDialog.themeMagazineDesc' },
  essay: { name: 'publishDialog.themeEssay', desc: 'publishDialog.themeEssayDesc' },
}

export function ThemePicker({
  value,
  onChange,
  disabled,
}: {
  value: ArticleTheme
  onChange: (theme: ArticleTheme) => void
  disabled?: boolean
}): ReactNode {
  const { t } = useLanguage()
  // Note / Magazine / Essai, in that order
  const order: ArticleTheme[] = ['note', 'magazine', 'essay'].filter((x): x is ArticleTheme =>
    (ARTICLE_THEMES as readonly string[]).includes(x),
  )
  return (
    <div
      role="radiogroup"
      aria-label={t('publishDialog.themeTitle')}
      className="grid grid-cols-3 gap-2.5"
    >
      {order.map((theme) => {
        const selected = value === theme
        return (
          <button
            key={theme}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(theme)}
            className={cn(
              'group flex flex-col gap-2 rounded-lg border p-1.5 text-start outline-none transition-[border-color,box-shadow,background-color]',
              'focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-60',
              selected
                ? 'border-foreground/70 bg-accent/60 shadow-[0_0_0_1px_var(--color-foreground)]'
                : 'border-border hover:border-foreground/30 hover:bg-accent/40',
            )}
          >
            <span className="block aspect-[3/2] w-full overflow-hidden rounded-md border border-black/10">
              <Schematic theme={theme} />
            </span>
            <span className="px-1 pb-1">
              <span className="block text-[13px] font-medium leading-tight">
                {t(LABEL_KEYS[theme].name)}
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                {t(LABEL_KEYS[theme].desc)}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
