'use client'

import { useLayoutEffect } from 'react'
import {
  persistThemePreference,
  normalizeThemeId,
  isDarkTheme,
  dataThemeFor,
} from '@/lib/apply-document-theme'

/**
 * Prevents the light flash in dark mode.
 *
 * On a route change, Next's root layout may rewrite the class of <html> from the
 * server (often "light"). Without a guard, a light frame shows before the next
 * React effect.
 *
 * useLayoutEffect: runs before the browser paints.
 * MutationObserver: restores the theme if React wrongly removes "dark".
 */
export function ThemeClassGuard() {
  useLayoutEffect(() => {
    let applying = false

    const preferredTheme = (): string => {
      try {
        const local = localStorage.getItem('theme-preference')
        if (local) return normalizeThemeId(local)
      } catch {
        /* localStorage indisponible */
      }
      const server = document.documentElement.getAttribute('data-server-theme') || 'light'
      return normalizeThemeId(server)
    }

    const wantsDarkClass = (theme: string): boolean =>
      isDarkTheme(
        normalizeThemeId(theme),
        window.matchMedia('(prefers-color-scheme: dark)').matches,
      )

    const sync = () => {
      if (applying) return
      applying = true
      try {
        persistThemePreference(preferredTheme())
      } finally {
        // Let the browser apply the DOM before re-arming
        queueMicrotask(() => {
          applying = false
        })
      }
    }

    // Immediately (before paint)
    sync()

    // After a possible React commit that overwrote <html>
    const raf1 = requestAnimationFrame(() => {
      sync()
      requestAnimationFrame(sync)
    })

    const root = document.documentElement
    const observer = new MutationObserver(() => {
      if (applying) return
      const theme = preferredTheme()
      const needDark = wantsDarkClass(theme)
      const hasDark = root.classList.contains('dark')
      if (needDark && !hasDark) {
        sync()
        return
      }
      // data-theme (white / black) wrongly removed by a server render
      const wanted = dataThemeFor(normalizeThemeId(theme))
      if (root.getAttribute('data-theme') !== wanted) {
        sync()
      }
    })

    observer.observe(root, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    })

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'theme-preference') sync()
    }
    window.addEventListener('storage', onStorage)

    return () => {
      cancelAnimationFrame(raf1)
      observer.disconnect()
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return null
}
