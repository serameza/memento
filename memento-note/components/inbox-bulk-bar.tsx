'use client'

import { FolderOpen, Trash2 } from 'lucide-react'
import { MoveToNotebookPicker } from '@/components/move-to-notebook-picker'
import { useLanguage } from '@/lib/i18n'
import { useNotebooks } from '@/context/notebooks-context'
import { cn } from '@/lib/utils'

export function InboxBulkBar({
  totalCount,
  selectedCount,
  busy,
  onSelectAll,
  onDeselectAll,
  onMove,
  onTrash,
}: {
  totalCount: number
  selectedCount: number
  busy?: boolean
  onSelectAll: () => void
  onDeselectAll: () => void
  onMove: (notebookId: string) => void
  onTrash: () => void
}) {
  const { t } = useLanguage()
  const { notebooks } = useNotebooks()
  const allSelected = totalCount > 0 && selectedCount === totalCount
  const hasSelection = selectedCount > 0

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={allSelected ? onDeselectAll : onSelectAll}
        disabled={totalCount === 0 || busy}
        className="h-7 rounded-md px-2 -ms-2 text-[13px] font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {allSelected ? t('notes.deselectAll') : t('notes.selectAll')}
      </button>
      {hasSelection && (
        <span className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
          {selectedCount === 1
            ? t('notes.selectedCountOne')
            : t('notes.selectedCount', { count: selectedCount })}
        </span>
      )}
      {hasSelection && (
        <div className="flex items-center gap-2 ms-auto">
          <MoveToNotebookPicker
            notebooks={notebooks}
            currentNotebookId={null}
            showGeneralNotes={false}
            onSelect={(notebookId) => {
              if (notebookId) onMove(notebookId)
            }}
          >
            <button
              type="button"
              disabled={busy}
              className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FolderOpen size={14} />
              {t('notes.bulkMove')}
            </button>
          </MoveToNotebookPicker>
          <button
            type="button"
            disabled={!hasSelection || busy}
            onClick={onTrash}
            className={cn(
              'flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              hasSelection
                ? 'text-destructive hover:bg-destructive/10'
                : 'cursor-not-allowed text-faint-foreground',
            )}
          >
            <Trash2 size={14} />
            {t('notes.bulkTrash')}
          </button>
        </div>
      )}
    </div>
  )
}
