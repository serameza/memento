'use client'

import { useQuery } from '@tanstack/react-query'
import { queryKeys } from './query-keys'
import type { Label } from '@/lib/types'

// Re-export query keys

// ===== useNotebooks =====
// ===== useLabels =====
export function useLabelsQuery(notebookId?: string | null) {
  return useQuery({
    queryKey: queryKeys.labels(notebookId),
    queryFn: async (): Promise<Label[]> => {
      const url = new URL('/api/labels', window.location.origin)
      if (notebookId) url.searchParams.set('notebookId', notebookId)
      const res = await fetch(url.toString(), { cache: 'no-store', credentials: 'include' })
      const data = await res.json()
      return data.data || []
    },
  })
}

// ===== invalidateHelpers =====
