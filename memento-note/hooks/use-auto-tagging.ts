import { useLanguage } from '@/lib/i18n'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { useState, useEffect, useRef, useCallback } from 'react'
import { useDebounce } from './use-debounce'
import { TagSuggestion } from '@/lib/ai/types'

interface UseAutoTaggingProps {
  content: string
  notebookId?: string | null
  enabled?: boolean
}

const MIN_WORDS = 15
const REANALYZE_AFTER_WORDS = 40

export function useAutoTagging({ content, notebookId, enabled = true }: UseAutoTaggingProps) {
  const { language } = useLanguage()
  const { hasAiConsent } = useAiConsent()
  const [suggestions, setSuggestions] = useState<TagSuggestion[]>([])
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Debounce content: analyse once the user pauses
  const debouncedContent = useDebounce(content, 2500)

  // Track previous notebookId to detect when note is moved to a notebook
  const previousNotebookId = useRef<string | null | undefined>(notebookId)
  // AbortController for cancelling in-flight requests
  const abortRef = useRef<AbortController | null>(null)

  // Words in the note at the last analysis: a model call per pause in typing is wasteful,
  // so a new analysis needs a real change in the text (or a new notebook).
  const lastAnalysis = useRef<{ words: number; notebookId?: string | null } | null>(null)

  const analyzeContent = useCallback(
    async (
      contentToAnalyze: string,
      currentNotebookId?: string | null,
      currentLanguage?: string,
    ) => {
      const words = (contentToAnalyze || '')
        .replace(/<[^>]+>/g, ' ')
        .split(/\s+/)
        .filter(Boolean).length
      if (words < MIN_WORDS) {
        setSuggestions([])
        return
      }
      const last = lastAnalysis.current
      if (
        last &&
        last.notebookId === currentNotebookId &&
        Math.abs(words - last.words) < REANALYZE_AFTER_WORDS
      ) {
        return
      }

      // Automatic analysis: without consent it simply does nothing. Asking (which redirects to the
      // settings) is reserved for explicit user actions, or a user who declined AI could not open a note.
      if (!hasAiConsent) {
        setSuggestions([])
        return
      }

      // Cancel previous request
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setIsAnalyzing(true)
      setError(null)

      try {
        const response = await fetch('/api/ai/tags', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: contentToAnalyze,
            notebookId: currentNotebookId || undefined,
            language: currentLanguage || document.documentElement.lang || 'en',
          }),
          signal: controller.signal,
        })

        if (controller.signal.aborted) return

        if (!response.ok) {
          throw new Error('Error during analysis')
        }

        const data = await response.json()
        lastAnalysis.current = { words, notebookId: currentNotebookId }
        setSuggestions(data.tags || [])
      } catch (err: any) {
        if (err.name === 'AbortError') return
        setError('Failed to generate suggestions')
      } finally {
        if (!controller.signal.aborted) {
          setIsAnalyzing(false)
        }
      }
    },
    [hasAiConsent],
  )

  // Trigger on content change
  useEffect(() => {
    if (!enabled) {
      setSuggestions([])
      return
    }

    analyzeContent(debouncedContent, notebookId, language)
  }, [debouncedContent, enabled, notebookId, language, analyzeContent])

  // Trigger when notebookId changes from null/undefined to a value
  useEffect(() => {
    if (!enabled) return

    const prev = previousNotebookId.current
    previousNotebookId.current = notebookId

    const wasMovedToNotebook = (prev === null || prev === undefined) && notebookId

    if (wasMovedToNotebook && content && content.length >= 10) {
      analyzeContent(content, notebookId, language)
    }
  }, [notebookId, content, enabled, language, analyzeContent])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  return {
    suggestions,
    isAnalyzing,
    error,
    clearSuggestions: () => setSuggestions([]),
  }
}
