import React from 'react'
import { TagSuggestion } from '@/lib/ai/types'
import { Sparkles, X, CheckCircle, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

interface GhostTagsProps {
  suggestions: TagSuggestion[]
  addedTags: string[]
  isAnalyzing: boolean
  onSelectTag: (tag: string) => void
  onDismissTag: (tag: string) => void
  className?: string
}

export function GhostTags({
  suggestions,
  addedTags,
  isAnalyzing,
  onSelectTag,
  onDismissTag,
  className,
}: GhostTagsProps) {
  const { t } = useLanguage()

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5 mt-2 min-h-6 empty:hidden', className)}>
      {isAnalyzing && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground motion-safe:animate-pulse">
          <Sparkles className="size-3.5 text-ai" aria-hidden />
          <span>{t('ai.analyzing')}</span>
        </div>
      )}

      {!isAnalyzing &&
        suggestions.map((suggestion) => {
          const isAdded = addedTags.some((t) => t.toLowerCase() === suggestion.tag.toLowerCase())
          const isNewLabel = suggestion.isNewLabel

          if (isAdded) {
            return (
              <div
                key={suggestion.tag}
                className="flex h-6 cursor-default items-center gap-1 rounded-md bg-muted px-2 text-xs text-muted-foreground"
              >
                <CheckCircle className="size-3" aria-hidden />
                {suggestion.tag}
              </div>
            )
          }

          return (
            <div
              key={suggestion.tag}
              className="group flex h-6 items-center rounded-md border border-dashed border-ai/45 text-ai transition-colors duration-150 animate-in fade-in hover:border-ai/70 hover:bg-ai-soft"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onSelectTag(suggestion.tag)
                }}
                className="flex h-full items-center gap-1 rounded-s-md ps-2 pe-1 text-xs text-ai transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={isNewLabel ? t('ai.autoLabels.createNewLabel') : t('ai.clickToAddTag')}
              >
                {isNewLabel ? (
                  <Plus className="size-3" aria-hidden />
                ) : (
                  <Sparkles className="size-3 text-ai" aria-hidden />
                )}
                {suggestion.tag}
                {isNewLabel && <span className="text-ai">{t('ai.autoLabels.new')}</span>}
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onDismissTag(suggestion.tag)
                }}
                className="flex h-full items-center rounded-e-md pe-1.5 ps-0.5 text-ai/70 transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={t('ai.ignoreSuggestion')}
                aria-label={t('ai.ignoreSuggestion')}
              >
                <X className="size-3" />
              </button>
            </div>
          )
        })}
    </div>
  )
}
