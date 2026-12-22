'use client'

import { useCallback, useEffect, useState } from 'react'

/**
 * List view preferences, per device: density (comfortable rows or one-line rows) and the
 * reading pane (list on the left, preview of the selected note on the right).
 * Several components read them (toolbar, list, page width): they stay in sync through an event.
 */
export type ListDensity = 'comfortable' | 'compact'

const DENSITY_KEY = 'memento-list-density'
const PANE_KEY = 'memento-list-reading-pane'
const EVENT = 'memento-list-preferences'

function read(): { density: ListDensity; readingPane: boolean } {
  try {
    return {
      density: localStorage.getItem(DENSITY_KEY) === 'compact' ? 'compact' : 'comfortable',
      readingPane: localStorage.getItem(PANE_KEY) === '1',
    }
  } catch {
    return { density: 'comfortable', readingPane: false }
  }
}

export function useListPreferences() {
  const [prefs, setPrefs] = useState<{ density: ListDensity; readingPane: boolean }>({
    density: 'comfortable',
    readingPane: false,
  })

  useEffect(() => {
    const sync = () => setPrefs(read())
    sync()
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const setDensity = useCallback((density: ListDensity) => {
    try {
      localStorage.setItem(DENSITY_KEY, density)
    } catch {
      /* private mode */
    }
    window.dispatchEvent(new Event(EVENT))
  }, [])

  const setReadingPane = useCallback((on: boolean) => {
    try {
      localStorage.setItem(PANE_KEY, on ? '1' : '0')
    } catch {
      /* private mode */
    }
    window.dispatchEvent(new Event(EVENT))
  }, [])

  return { ...prefs, setDensity, setReadingPane }
}
