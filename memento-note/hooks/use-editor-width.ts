'use client'

import { useCallback, useEffect, useState } from 'react'

/** Reading width of the full-page editor, remembered on this device. */
type EditorWidth = 'normal' | 'wide'

const STORAGE_KEY = 'memento:editor-width'
const CHANGE_EVENT = 'memento:editor-width-change'

function readWidth(): EditorWidth {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'wide' ? 'wide' : 'normal'
  } catch {
    return 'normal'
  }
}

export function useEditorWidth(): [EditorWidth, (width: EditorWidth) => void] {
  const [width, setWidthState] = useState<EditorWidth>('normal')

  useEffect(() => {
    setWidthState(readWidth())
    // Toolbar and page body use the hook separately: keep them in step.
    const sync = () => setWidthState(readWidth())
    window.addEventListener(CHANGE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const setWidth = useCallback((next: EditorWidth) => {
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* storage unavailable: applies to this page only */
    }
    setWidthState(next)
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }, [])

  return [width, setWidth]
}
