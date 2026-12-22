'use client'

import { createContext, useContext, useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { interpolate } from '@/lib/i18n/format-param'
import type { ReactNode } from 'react'
import {
  SupportedLanguage,
  loadTranslations,
  getTranslationValue,
  Translations,
} from './load-translations'
import { isSupportedLanguage, textDirection } from './languages'

type LanguageContextType = {
  language: SupportedLanguage
  setLanguage: (lang: SupportedLanguage) => void
  t: (key: string, params?: Record<string, string | number>) => string
  translations: Translations
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined)

function updateDocumentDirection(lang: SupportedLanguage) {
  document.documentElement.lang = lang
  document.documentElement.dir = textDirection(lang)
}

/** The device follows: next pages and the requests that read the cookie. */
function saveDeviceLanguage(lang: SupportedLanguage) {
  localStorage.setItem('user-language', lang)
  document.cookie = `user-language=${lang};path=/;max-age=${60 * 60 * 24 * 365};samesite=lax`
  updateDocumentDirection(lang)
}

export function LanguageProvider({
  children,
  initialLanguage = 'en',
  initialTranslations,
  partialTranslations = false,
  languageFromAccount = false,
}: {
  children: ReactNode
  initialLanguage?: SupportedLanguage
  /** Texts of `initialLanguage`, from `loadTranslations` on the server. Always pass them: without
   *  them, raw keys show until the browser has loaded the file. */
  initialTranslations?: Translations
  /** `initialTranslations` holds some sections only (`pickSections`): a missing key loads the rest. */
  partialTranslations?: boolean
  /** `initialLanguage` was chosen in the settings: it replaces the language saved on this device. */
  languageFromAccount?: boolean
}) {
  // Use server-provided initialLanguage and translations for the first render
  // to ensure client hydration matches server HTML exactly.
  const [language, setLanguageState] = useState<SupportedLanguage>(initialLanguage)

  const [translations, setTranslations] = useState<Translations>(
    initialTranslations ?? ({} as Translations),
  )

  /** Language of the texts on screen; null until some are there. */
  const loadedRef = useRef<SupportedLanguage | null>(initialTranslations ? initialLanguage : null)
  const partialRef = useRef(partialTranslations)

  // Load saved preference from cookie only (explicit picker). localStorage
  // without cookie used to override note-based detection with a stale 'en'.
  useEffect(() => {
    if (languageFromAccount) {
      saveDeviceLanguage(initialLanguage)
      return
    }
    const cookie = document.cookie
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('user-language='))
      ?.split('=')[1] as SupportedLanguage | undefined
    if (cookie && isSupportedLanguage(cookie) && cookie !== initialLanguage) {
      setLanguageState(cookie)
    }
  }, [initialLanguage, languageFromAccount])

  // The server already sent the texts of the first language: load a file only for another one.
  useEffect(() => {
    if (loadedRef.current === language) return
    let cancelled = false

    void loadTranslations(language).then((loaded) => {
      if (cancelled) return
      const isFirst = loadedRef.current === null
      loadedRef.current = language
      partialRef.current = false
      setTranslations(loaded)
      if (!isFirst) updateDocumentDirection(language)
    })
    return () => {
      cancelled = true
    }
  }, [language])

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang)
    saveDeviceLanguage(lang)
  }, [])

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      const value = getTranslationValue(translations, key)

      if (value === key && partialRef.current && typeof window !== 'undefined') {
        partialRef.current = false
        void loadTranslations(language).then((full) => {
          if (loadedRef.current === language) setTranslations(full)
        })
      }

      return params ? interpolate(value, params, language) : value
    },
    [translations, language],
  )

  const value = useMemo(
    () => ({ language, setLanguage, t, translations }),
    [language, setLanguage, t, translations],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }
  return context
}
