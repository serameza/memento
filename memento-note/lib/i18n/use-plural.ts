'use client'

import { useCallback } from 'react'
import { useLanguage } from './LanguageProvider'

/**
 * Plural-aware translation: `tp('sidebar.dueCards', 3)` reads `sidebar.dueCards_one`, `_two`, `_few`,
 * `_many`… according to the plural rules of the current language, and falls back to `_other`.
 * `{count}` is filled in; other `{params}` can be passed as the third argument.
 */
export function usePlural() {
  const { t, language } = useLanguage()
  return useCallback(
    (key: string, count: number, params: Record<string, string | number> = {}) => {
      let rule = 'other'
      try {
        rule = new Intl.PluralRules(language).select(count)
      } catch {
        // unknown locale tag: keep the 'other' form
      }
      const full = `${key}_${rule}`
      const value = t(full, { ...params, count })
      return value === full ? t(`${key}_other`, { ...params, count }) : value
    },
    [t, language],
  )
}
