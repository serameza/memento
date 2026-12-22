'use client'

import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { LanguageProvider, useLanguage } from '@/lib/i18n/LanguageProvider'
import type { SupportedLanguage, Translations } from '@/lib/i18n/load-translations'
import { QueryProvider } from '@/components/query-provider'
import { textDirection } from '@/lib/i18n/languages'

function DirWrapper({ children }: { children: ReactNode }) {
  const { language } = useLanguage()
  const dir = textDirection(language)

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = dir
  }, [language, dir])

  return (
    <div dir={dir} className="contents">
      {children}
    </div>
  )
}

/** Providers of the pages anyone can read: published notes and notebook sites. */
export function PublishedPageProviders({
  children,
  initialLanguage,
  initialTranslations,
}: {
  children: ReactNode
  initialLanguage: SupportedLanguage
  /** Sections of the published pages only: `pickSections(translations, PUBLIC_SECTIONS)`. */
  initialTranslations: Translations
}) {
  return (
    <QueryProvider>
      <LanguageProvider
        initialLanguage={initialLanguage}
        initialTranslations={initialTranslations}
        partialTranslations
      >
        <DirWrapper>{children}</DirWrapper>
      </LanguageProvider>
    </QueryProvider>
  )
}
