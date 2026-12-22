import type { ReactNode } from 'react'
import Link from 'next/link'
import { detectUserLanguage } from '@/lib/i18n/detect-user-language'
import { textDirection } from '@/lib/i18n/languages'
import { getServerTranslator } from '@/lib/i18n/server-translator'

/** Frame of the guide, in the language of the reader. */
export default async function HelpLayout({ children }: { children: ReactNode }) {
  const [language, t] = await Promise.all([detectUserLanguage(), getServerTranslator()])
  return (
    <div
      lang={language}
      dir={textDirection(language)}
      className="min-h-dvh bg-card font-sans text-foreground"
    >
      <a
        href="#guide"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-3 focus:z-20 focus:rounded-lg focus:bg-foreground focus:px-3 focus:py-2 focus:text-sm focus:text-background"
      >
        {t('common.skipToContent')}
      </a>
      <header className="sticky top-0 z-10 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[84rem] items-center justify-between gap-4 px-5 sm:px-8">
          <Link
            href="/help"
            className="flex items-center gap-2.5 rounded-md font-serif text-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden
              className="flex size-7 items-center justify-center rounded-lg bg-foreground font-serif text-base italic text-background"
            >
              m
            </span>
            {t('help.guide')}
          </Link>
          <Link
            href="/home"
            className="rounded-full border border-border bg-card px-4 py-1.5 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('help.openApp')}
          </Link>
        </div>
      </header>
      <main id="guide">{children}</main>
    </div>
  )
}
