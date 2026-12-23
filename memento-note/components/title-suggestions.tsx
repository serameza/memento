import { TitleSuggestion } from '@/hooks/use-title-suggestions'
import { Sparkles, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { useLanguage } from '@/lib/i18n'

interface TitleSuggestionsProps {
  suggestions: TitleSuggestion[]
  onSelect: (title: string) => void
  onDismiss: () => void
}

export function TitleSuggestions({ suggestions, onSelect, onDismiss }: TitleSuggestionsProps) {
  const { t } = useLanguage()
  const { isSimulated } = useAiConsent()

  if (suggestions.length === 0) return null

  return (
    <div className="mt-2 p-3 bg-muted/90 border border-border rounded-lg animate-in fade-in slide-in-from-top-2 duration-300">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Sparkles className="w-4 h-4" />
          <span>{t('titleSuggestions.title')}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-1">
        {suggestions.map((suggestion, index) => (
          <button
            key={index}
            type="button"
            onClick={() => onSelect(suggestion.title)}
            className={cn(
              'w-full text-left px-3 py-2 rounded-md transition-all',
              'hover:bg-muted/80',
              'text-sm text-foreground',
              'border border-transparent hover:border-border',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-medium">{suggestion.title}</span>
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {suggestion.confidence}%
              </span>
            </div>
            {suggestion.reasoning && (
              <p className="text-xs text-foreground mt-1">{suggestion.reasoning}</p>
            )}
          </button>
        ))}
      </div>
      {isSimulated && (
        <p className="mt-2 px-3 text-xs text-muted-foreground">{t('demo.simulated')}</p>
      )}
    </div>
  )
}
