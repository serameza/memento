/**
 * Chart Suggestion Service
 * Frontend service for calling the AI chart suggestions API
 * A regex parser answers first; the AI is only called when it finds no data.
 */

import { parseChartData, generateChartSuggestions } from '@/lib/chart/parser'

export interface ChartSuggestion {
  type: 'bar' | 'horizontal-bar' | 'line' | 'area' | 'pie' | 'radar' | 'funnel' | 'gauge'
  title: string
  data: { label: string; value: number }[]
  description: string
  rationale?: string
}

export interface SuggestChartsResponse {
  suggestions: ChartSuggestion[]
  analyzedText: string
  detectedData: string
  hasData: boolean
  error?: string
}

interface SuggestChartsRequest {
  content: string
  selection?: string | null
  noteId?: string
}

// Simple in-memory cache with 5-minute TTL
const CACHE_TTL = 5 * 60 * 1000 // 5 minutes
const cache = new Map<string, { data: SuggestChartsResponse; timestamp: number }>()

function getCacheKey(content: string, selection: string | null | undefined): string {
  // Use content hash + selection as cache key
  const textToHash = selection ? content + ':::' + selection : content
  // Simple hash function
  let hash = 0
  for (let i = 0; i < textToHash.length; i++) {
    hash = (hash << 5) - hash + textToHash.charCodeAt(i)
    hash = hash & hash // Convert to 32bit integer
  }
  return String(hash)
}

function getCached(key: string): SuggestChartsResponse | null {
  const entry = cache.get(key)
  if (!entry) return null
  if (Date.now() - entry.timestamp > CACHE_TTL) {
    cache.delete(key)
    return null
  }
  return entry.data
}

function setCached(key: string, data: SuggestChartsResponse): void {
  cache.set(key, { data, timestamp: Date.now() })
  // Limit cache size to 50 entries
  if (cache.size > 50) {
    const firstKey = cache.keys().next().value
    cache.delete(firstKey || '')
  }
}

/**
 * Call the AI chart suggestions API
 * The regex parser is tried first; the AI is only called when it finds no data.
 * @param request - The request parameters
 * @returns Promise with the chart suggestions
 */
export async function suggestCharts(request: SuggestChartsRequest): Promise<SuggestChartsResponse> {
  // Check cache first
  const cacheKey = getCacheKey(request.content || '', request.selection)

  const cached = getCached(cacheKey)
  if (cached) {
    return cached
  }

  // Regex parser first, no AI call
  const textToParse = request.selection || request.content || ''
  const parsed = parseChartData(textToParse)

  if (parsed.hasData && parsed.confidence > 0.3) {
    const suggestions = generateChartSuggestions(parsed.data)

    const response: SuggestChartsResponse = {
      suggestions,
      analyzedText: textToParse.substring(0, 200),
      detectedData: `${parsed.data.length} data points found`,
      hasData: true,
    }

    // Cache the fast result
    setCached(cacheKey, response)
    return response
  }

  try {
    const response = await fetch('/api/ai/suggest-charts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
      return {
        suggestions: [],
        analyzedText: '',
        detectedData: '',
        hasData: false,
        error: errorData.error || `HTTP ${response.status}`,
      }
    }

    const data = (await response.json()) as SuggestChartsResponse

    // Cache successful responses
    if (!data.error) setCached(cacheKey, data)

    return data
  } catch (error) {
    console.error('[suggestCharts] Network error:', error)
    return {
      suggestions: [],
      analyzedText: '',
      detectedData: '',
      hasData: false,
      error: error instanceof Error ? error.message : 'Network error',
    }
  }
}

/**
 * Convert a chart suggestion to raw chart format (no markdown ticks)
 * This is the content that goes inside <code class="language-chart">
 * @param suggestion - The chart suggestion to convert
 * @returns Raw chart content string
 */
export function chartSuggestionToMarkdown(suggestion: ChartSuggestion): string {
  const lines = [
    suggestion.type,
    suggestion.title,
    ...suggestion.data.map((d) => `${d.label}: ${d.value}`),
  ]
  return lines.join('\n')
}
