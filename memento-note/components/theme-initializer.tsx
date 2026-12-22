'use client'

import { useLayoutEffect } from 'react'
import {
  applyDocumentTheme,
  normalizeThemeId,
  persistThemePreference,
  isDarkTheme,
} from '@/lib/apply-document-theme'
import { applyNoteFontClass, normalizeNoteFont } from '@/lib/theme/note-font'

interface ThemeInitializerProps {
  theme?: string
  fontSize?: string
  fontFamily?: string
  accentColor?: string
}

export function ThemeInitializer({
  theme,
  fontSize,
  fontFamily,
  accentColor,
}: ThemeInitializerProps) {
  // useLayoutEffect: before paint (useEffect is too late and flashes light)
  useLayoutEffect(() => {
    const root = document.documentElement

    const applyFontSize = (s?: string) => {
      const size = s || 'medium'

      const fontSizeMap: Record<string, string> = {
        small: '14px',
        medium: '16px',
        large: '18px',
        'extra-large': '20px',
      }

      const fontSizeFactorMap: Record<string, number> = {
        small: 0.95,
        medium: 1.0,
        large: 1.1,
        'extra-large': 1.25,
      }

      root.style.setProperty('--user-font-size', fontSizeMap[size] || '16px')
      root.style.setProperty('--user-font-size-factor', (fontSizeFactorMap[size] || 1).toString())
    }

    // Signed in, the account theme (server) wins; otherwise the device's last choice.
    const fromAccount = root.getAttribute('data-theme-source') === 'account'
    const localTheme = localStorage.getItem('theme-preference')
    const effectiveTheme = normalizeThemeId(fromAccount ? theme : localTheme || theme)

    // Apply the theme before paint (cookie and dark class together)
    applyDocumentTheme(effectiveTheme)
    persistThemePreference(effectiveTheme)

    // Browser color-scheme (inputs, scrollbars): avoids light native chrome
    try {
      const dark = isDarkTheme(
        effectiveTheme,
        window.matchMedia('(prefers-color-scheme: dark)').matches,
      )
      root.style.colorScheme = dark ? 'dark' : 'light'
    } catch {
      /* ignore */
    }

    applyFontSize(fontSize)

    const localFontFamily = localStorage.getItem('font-family')
    const effectiveFontFamily = normalizeNoteFont(localFontFamily || fontFamily)
    applyNoteFontClass(root, effectiveFontFamily)
    if (!localFontFamily && fontFamily) {
      localStorage.setItem('font-family', fontFamily)
    }

    const localAccent = localStorage.getItem('accent-color')
    const serverAccent = accentColor || null
    const effectiveAccent = serverAccent || localAccent || '#A47148'
    root.style.setProperty('--color-brand-accent', effectiveAccent)
    if (serverAccent && localAccent !== serverAccent) {
      localStorage.setItem('accent-color', serverAccent)
    }
  }, [theme, fontSize, fontFamily, accentColor])

  return null
}
