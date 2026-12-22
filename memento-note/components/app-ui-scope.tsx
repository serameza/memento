'use client'

import { useEffect } from 'react'

/**
 * The app design system (`.app-ui` tokens in globals.css) is scoped to signed-in routes.
 * The layout puts the class on its own root; this also puts it on <html> while an app
 * route is mounted, so menus, dialogs and popovers (portalled into <body>) follow it.
 */
export function AppUiScope() {
  useEffect(() => {
    const root = document.documentElement
    root.classList.add('app-ui')
    return () => root.classList.remove('app-ui')
  }, [])
  return null
}
