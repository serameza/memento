'use client'

import { createContext, useContext, type ReactNode } from 'react'

/** Whether the user opted into experimental features (Workshop, Brainstorm). */
const LabsContext = createContext(false)

export function LabsProvider({ showLabs, children }: { showLabs: boolean; children: ReactNode }) {
  return <LabsContext.Provider value={showLabs}>{children}</LabsContext.Provider>
}

export function useShowLabs() {
  return useContext(LabsContext)
}
