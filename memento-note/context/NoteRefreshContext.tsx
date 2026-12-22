'use client'

import { createContext, useContext, useState, useCallback, useMemo, type ReactNode } from 'react'

/** Asks `NotebooksProvider` to reload the notebooks from outside React Query. */
interface NoteRefreshContextType {
  notebooksRefreshKey: number
  triggerNotebooksRefresh: () => void
}

const NoteRefreshContext = createContext<NoteRefreshContextType | undefined>(undefined)

export function NoteRefreshProvider({ children }: { children: ReactNode }) {
  const [notebooksRefreshKey, setNotebooksRefreshKey] = useState(0)

  const triggerNotebooksRefresh = useCallback(() => {
    setNotebooksRefreshKey((prev) => prev + 1)
  }, [])

  const value = useMemo(
    () => ({ notebooksRefreshKey, triggerNotebooksRefresh }),
    [notebooksRefreshKey, triggerNotebooksRefresh],
  )

  return <NoteRefreshContext.Provider value={value}>{children}</NoteRefreshContext.Provider>
}

export function useNoteRefresh() {
  const context = useContext(NoteRefreshContext)
  if (!context) {
    throw new Error('useNoteRefresh must be used within NoteRefreshProvider')
  }
  return context
}
