'use client'

import React, { useRef } from 'react'
import { FileText } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HUE_TINT_CLASS, hueVars } from './tree-metrics'

/** Custom drag type carried by note rows; notebook rows and the inbox accept it. */
export const NOTE_DRAG_MIME = 'application/x-memento-note'

/** True while a note row (not a notebook, not a file, not text) is being dragged. */
export function isNoteDrag(e: React.DragEvent) {
  return Array.from(e.dataTransfer?.types ?? []).includes(NOTE_DRAG_MIME)
}

/** What a sidebar note row needs to know about a note. */
export type RowNote = { id: string; title: string; notebookId: string | null }

type RowAction = {
  icon: React.ComponentType<{ size?: number; className?: string }>
  label: string
  onClick: () => void
}

type SidebarNoteRowProps = {
  note: RowNote
  isOpen: boolean
  /** `tree`: under a notebook, indented, with a file icon. `section`: Pinned / Recent, with a notebook dot. */
  variant: 'tree' | 'section'
  /** Tree only: inline-start padding in px. */
  indentPx?: number
  /** Tree only: title shown when it differs from the note's (prefix of a group removed). The full title stays in the tooltip. */
  displayTitle?: string
  /** Tree only: id of the group row this note sits under (for keyboard navigation). */
  groupId?: string
  /** Tree only: hue of the note's notebook; tints the row while the note is open. */
  hue?: string
  /** Section only: hue of the note's notebook, or null for the inbox (neutral dot). */
  dotColor?: string | null
  /** Quiet action revealed at the end of the row on hover / focus. */
  action?: RowAction
  onOpen: (note: RowNote) => void
  /** Right-click, ContextMenu key or Shift+F10: `point` is where the menu opens. */
  onMenu: (note: RowNote, anchor: HTMLElement, point: { x: number; y: number }) => void
}

const actionClass =
  'flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-shell-active hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/**
 * One note in the sidebar (tree, Pinned, Recent): opens the note, can be dragged onto a
 * notebook, has the note context menu. Same swap pattern as notebook rows for hover actions.
 */
export function SidebarNoteRow({
  note,
  isOpen,
  variant,
  indentPx,
  displayTitle,
  groupId,
  hue,
  dotColor,
  action,
  onOpen,
  onMenu,
}: SidebarNoteRowProps) {
  const rowRef = useRef<HTMLDivElement>(null)
  const isTree = variant === 'tree'
  const Action = action?.icon

  return (
    <div
      ref={rowRef}
      data-note-id={note.id}
      draggable
      onDragStart={(e) => {
        e.stopPropagation()
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData(NOTE_DRAG_MIME, note.id)
        e.dataTransfer.setData('text/plain', note.title)
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (rowRef.current) onMenu(note, rowRef.current, { x: e.clientX, y: e.clientY })
      }}
      className={cn(
        'group relative flex items-center rounded-lg pe-2 transition-colors duration-150',
        'h-[30px] text-[13px]',
        isOpen ? (isTree && hue ? HUE_TINT_CLASS : 'bg-shell-active') : 'hover:bg-shell-hover',
      )}
      style={{
        paddingInlineStart: isTree ? `${indentPx ?? 0}px` : '18px',
        ...(isTree && hue ? hueVars(hue) : null),
      }}
    >
      <button
        type="button"
        onClick={() => onOpen(note)}
        onKeyDown={(e) => {
          if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
            e.preventDefault()
            const rect = e.currentTarget.getBoundingClientRect()
            if (rowRef.current)
              onMenu(note, rowRef.current, { x: rect.left + 28, y: rect.bottom - 4 })
          }
        }}
        aria-current={isOpen ? 'page' : undefined}
        title={note.title}
        aria-label={displayTitle && displayTitle !== note.title ? note.title : undefined}
        data-group-id={isTree ? groupId : undefined}
        data-tree-item={isTree ? 'note' : undefined}
        data-parent-id={isTree ? (note.notebookId ?? undefined) : undefined}
        className={cn(
          'flex h-full min-w-0 flex-1 items-center rounded-lg text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          isTree ? 'gap-1.5' : 'gap-3',
          isOpen
            ? 'font-medium text-foreground'
            : 'text-muted-foreground group-hover:text-foreground',
        )}
      >
        {isTree ? (
          <FileText size={15} strokeWidth={1.75} className="shrink-0 opacity-55" aria-hidden />
        ) : (
          <span
            aria-hidden
            className={cn(
              'h-1.5 w-1.5 shrink-0 rounded-full',
              !dotColor && 'bg-muted-foreground/40',
            )}
            style={dotColor ? { background: dotColor } : undefined}
          />
        )}
        <span className="truncate">{displayTitle ?? note.title}</span>
      </button>
      {action && Action && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            action.onClick()
          }}
          className={cn(
            actionClass,
            'ms-1 hidden group-hover:flex group-focus-within:flex max-md:flex',
          )}
          title={action.label}
          aria-label={action.label}
        >
          <Action size={12} />
        </button>
      )}
    </div>
  )
}
