'use server'

import { semanticSearchService, SearchResult } from '@/lib/ai/services/semantic-search.service'
import { auth } from '@/auth'
import { markAiUsage } from '@/lib/ai/usage/context'

interface SemanticSearchResponse {
  results: SearchResult[]
  query: string
  totalResults: number
}

/**
 * Perform hybrid semantic + keyword search
 * Supports contextual search within notebook (IA5)
 */
export async function semanticSearch(
  query: string,
  options?: {
    limit?: number
    threshold?: number
    notebookId?: string // restricts the search to one notebook
  },
): Promise<SemanticSearchResponse> {
  const session = await auth()
  if (session?.user?.id) {
    markAiUsage({ userId: session.user.id, feature: 'semantic_search' })
  }

  try {
    const results = await semanticSearchService.search(query, {
      limit: options?.limit || 20,
      threshold: options?.threshold || 0.3,
      notebookId: options?.notebookId,
    })

    return {
      results,
      query,
      totalResults: results.length,
    }
  } catch (error) {
    console.error('Error in semantic search action:', error)
    throw error
  }
}
