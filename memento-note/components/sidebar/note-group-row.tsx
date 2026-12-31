'use client'

import React from 'react'
import { ChevronRight, Layers } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import { OpenNoteMark } from '@/components/open-note-mark'
import { TREE_CHEVRON_PX } from './tree-metrics'

type NoteGroupRowProps = {
  label: string
  count: number
  expanded: boolean
  /** True when the open note is inside: the row reads as the place you are in, even folded. */
  holdsOpenNote: boolean
  /** A note of the group open in a tab but not on screen: marked on the group while it is folded. */
  tabNoteId?: string
  /** Inline-start padding in px (same as a note row of this level). */
  indentPx: number
  /** Unique id of the group in the tree (notebook + prefix). */
  groupId: string
  notebookId: string
  onToggle: () => void
}

/**
 * Row of a group of notes sharing a title prefix: same 30px metrics as a note row, a chevron
 * like the notebooks', a quiet icon, the prefix, the count at the end.
 */
export function NoteGroupRow({
  label,
  count,
  expanded,
  holdsOpenNote,
  tabNoteId,
  indentPx,
  groupId,
  notebookId,
  onToggle,
}: NoteGroupRowProps) {
  const { t, language } = useLanguage()
  const fmt = new Intl.NumberFormat(language, { useGrouping: false })
  return (
    <div
      className="group relative flex h-[30px] items-center rounded-lg pe-2 text-[13px] transition-colors duration-150 hover:bg-shell-hover motion-reduce:transition-none"
      style={{ paddingInlineStart: `${indentPx}px` }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-label={t('sidebarNav.groupAria', { name: label, count })}
        title={label}
        data-tree-item="group"
        data-group-id={groupId}
        data-parent-id={notebookId}
        data-expandable="true"
        className="flex h-full min-w-0 flex-1 items-center rounded-lg text-start text-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span
          className="flex shrink-0 items-center justify-center text-muted-foreground/80 group-hover:text-foreground"
          style={{ width: TREE_CHEVRON_PX }}
          aria-hidden
        >
          <ChevronRight
            size={12}
            strokeWidth={2.25}
            className={cn(
              'transition-transform duration-150 motion-reduce:transition-none rtl:-scale-x-100',
              expanded && 'rotate-90 rtl:-rotate-90',
            )}
          />
        </span>
        <Layers size={15} strokeWidth={1.75} className="shrink-0 opacity-55" aria-hidden />
        <span className="ms-1.5 truncate font-medium">{label}</span>
        {!expanded && holdsOpenNote && (
          <span className="ms-1.5 h-1 w-1 shrink-0 rounded-full bg-foreground/50" aria-hidden />
        )}
        {!expanded && tabNoteId && <OpenNoteMark noteId={tabNoteId} className="ms-2" />}
      </button>
      <span className="ms-2 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
        {fmt.format(count)}
      </span>
    </div>
  )
}
