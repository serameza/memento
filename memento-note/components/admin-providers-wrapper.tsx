'use client'

import { LanguageProvider } from '@/lib/i18n/LanguageProvider'
import { NoteRefreshProvider } from '@/context/NoteRefreshContext'
import { QueryProvider } from '@/components/query-provider'
import type { Translations } from '@/lib/i18n/load-translations'
import type { ReactNode } from 'react'

interface AdminProvidersWrapperProps {
  children: ReactNode
  initialLanguage?: string
  languageFromAccount?: boolean
  initialTranslations?: Translations
}

export function AdminProvidersWrapper({
  children,
  initialLanguage = 'en',
  languageFromAccount = false,
  initialTranslations,
}: AdminProvidersWrapperProps) {
  return (
    <QueryProvider>
      <NoteRefreshProvider>
        <LanguageProvider
          initialLanguage={initialLanguage as any}
          languageFromAccount={languageFromAccount}
          initialTranslations={initialTranslations}
        >
          {children}
        </LanguageProvider>
      </NoteRefreshProvider>
    </QueryProvider>
  )
}
