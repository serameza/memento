'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { EN_PAGE_LABELS, type PageLabels } from '@/lib/interactive-page/labels'

type PageContextValue = {
  labels: PageLabels
  /** Language of the PAGE (not of the visitor). */
  lang: string
  /** Scope of persisted reader state (checklists): one per published page. */
  storageScope: string
}

const Ctx = createContext<PageContextValue>({
  labels: EN_PAGE_LABELS,
  lang: 'en',
  storageScope: 'preview',
})

export function PageContextProvider({
  labels,
  lang,
  storageScope,
  children,
}: {
  labels?: PageLabels
  lang: string
  storageScope: string
  children: ReactNode
}) {
  const value = useMemo(
    () => ({ labels: labels ?? EN_PAGE_LABELS, lang, storageScope }),
    [labels, lang, storageScope],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePageContext(): PageContextValue {
  return useContext(Ctx)
}
