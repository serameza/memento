'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { useLanguage } from '@/lib/i18n'
import { SETTINGS_TITLE_KEYS } from '@/components/settings/SettingsNav'

const TITLE_KEYS: Record<string, string> = Object.fromEntries(
  Object.entries(SETTINGS_TITLE_KEYS).map(([id, key]) => [`/settings/${id}`, key]),
)

export function SettingsDocumentTitle() {
  const pathname = usePathname()
  const { t } = useLanguage()

  useEffect(() => {
    const key = Object.keys(TITLE_KEYS).find(
      (href) => pathname === href || pathname.startsWith(`${href}/`),
    )
    const section = key ? t(TITLE_KEYS[key]) : t('settings.title')
    document.title = `${section} — Memento`
  }, [pathname, t])

  return null
}
