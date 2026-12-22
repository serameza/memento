'use client'

import { useNoteEditorContext } from './note-editor-context'
import { LabelBadge } from '../label-badge'
import { GhostTags } from '../ghost-tags'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

export function NoteMetadataSection() {
  const { state, actions, readOnly, globalLabels } = useNoteEditorContext()
  const { t } = useLanguage()

  const getLabelType = (name: string): 'ai' | 'user' => {
    const found = globalLabels.find((l) => l.name.toLowerCase() === name.toLowerCase())
    return (found as any)?.type === 'ai' ? 'ai' : 'user'
  }

  return (
    <div className="space-y-4">
      {/* Labels */}
      {state.labels.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {state.labels.map((label) => (
            <LabelBadge
              key={label}
              label={label}
              type={getLabelType(label)}
              onRemove={() => actions.handleRemoveLabel(label)}
            />
          ))}
        </div>
      )}

      {/* Ghost Tags - only show in dialog mode */}
      {!readOnly && !state.isMarkdown && (
        <GhostTags
          suggestions={state.filteredSuggestions}
          addedTags={state.labels}
          isAnalyzing={state.isAnalyzingSuggestions}
          onSelectTag={actions.handleSelectGhostTag}
          onDismissTag={actions.handleDismissGhostTag}
        />
      )}

      {/* Color indicator */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-foreground/50">{t('notes.color')}:</span>
        <div className={cn('w-4 h-4 rounded-full', state.colorClasses?.bg || 'bg-muted')} />
      </div>

      {/* Size indicator */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-foreground/50">{t('notes.size')}:</span>
        <span className="text-xs">{t(`notes.${state.size}`)}</span>
      </div>
    </div>
  )
}
