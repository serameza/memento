'use client'

import React, { useMemo, useState } from 'react'
import { ChevronRight, ChevronDown, Check, Search, Inbox } from 'lucide-react'
import { motion, AnimatePresence } from 'motion/react'
import { getNotebookHue } from '@/lib/theme/notebook-colors'
import { cn } from '@/lib/utils'

export type NotebookPickerItem = {
  id: string
  name: string
  icon?: string | null
  /** Palette key or legacy hex: drives the notebook dot. */
  color?: string | null
  parentId?: string | null
  trashedAt?: Date | string | null
}

const PANEL_WIDTH = 280
const PANEL_HEIGHT = 350
const VIEWPORT_PADDING = 8

export function getNotebookPickerPosition(
  rect: DOMRect,
  options?: {
    preferDropUp?: boolean
    align?: 'start' | 'end'
    panelWidth?: number
    panelHeight?: number
  },
): React.CSSProperties {
  const panelWidth = options?.panelWidth ?? PANEL_WIDTH
  const panelHeight = options?.panelHeight ?? PANEL_HEIGHT
  const align = options?.align ?? 'start'
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight

  let left = align === 'end' ? rect.right - panelWidth : rect.left
  left = Math.max(VIEWPORT_PADDING, Math.min(left, viewportWidth - panelWidth - VIEWPORT_PADDING))

  const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_PADDING
  const spaceAbove = rect.top - VIEWPORT_PADDING
  const preferDropUp = options?.preferDropUp ?? false
  const openUp = preferDropUp || (spaceBelow < panelHeight && spaceAbove > spaceBelow)

  if (openUp) {
    const bottom = viewportHeight - rect.top + VIEWPORT_PADDING
    return {
      position: 'fixed',
      bottom: Math.max(VIEWPORT_PADDING, bottom),
      left,
      width: panelWidth,
      maxHeight: Math.min(panelHeight, rect.top - VIEWPORT_PADDING * 2),
      zIndex: 9999,
    }
  }

  const top = rect.bottom + VIEWPORT_PADDING
  return {
    position: 'fixed',
    top: Math.min(top, viewportHeight - VIEWPORT_PADDING),
    left,
    width: panelWidth,
    maxHeight: Math.min(panelHeight, viewportHeight - top - VIEWPORT_PADDING),
    zIndex: 9999,
  }
}

type NotebookHierarchyPanelProps = {
  notebooks: NotebookPickerItem[]
  selectedId?: string | null
  onSelect: (id: string) => void
  onClose: () => void
  searchPlaceholder?: string
  footerLabel?: string
  closeLabel?: string
  showGeneralNotes?: boolean
  generalNotesLabel?: string
  onSelectGeneralNotes?: () => void
  className?: string
  style?: React.CSSProperties
}

export function NotebookHierarchyPanel({
  notebooks,
  selectedId = null,
  onSelect,
  onClose,
  searchPlaceholder = 'Filter notebooks…',
  footerLabel,
  closeLabel = 'Close',
  showGeneralNotes = false,
  generalNotesLabel = 'General Notes',
  onSelectGeneralNotes,
  className = '',
  style,
}: NotebookHierarchyPanelProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())

  const activeNotebooks = useMemo(() => notebooks.filter((nb) => !nb.trashedAt), [notebooks])

  const toggleExpand = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    const next = new Set(expandedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setExpandedIds(next)
  }

  const renderTree = (parentId: string | null | undefined, level = 0): React.ReactNode => {
    const children = activeNotebooks.filter((nb) => (nb.parentId ?? null) === (parentId ?? null))
    if (children.length === 0) return null

    return (
      <div className={level > 0 ? 'ms-[18px] border-s border-border ps-1.5' : ''}>
        {children.map((notebook) => {
          const isExpanded = expandedIds.has(notebook.id) || searchQuery.length > 0
          const hasChildren = activeNotebooks.some((nb) => nb.parentId === notebook.id)
          const isSelected = selectedId === notebook.id

          if (searchQuery && !notebook.name.toLowerCase().includes(searchQuery.toLowerCase())) {
            const hasMatchingChild = (id: string): boolean => {
              const kids = activeNotebooks.filter((nb) => nb.parentId === id)
              return kids.some(
                (nb) =>
                  nb.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  hasMatchingChild(nb.id),
              )
            }
            if (!hasMatchingChild(notebook.id)) return null
          }

          return (
            <div key={notebook.id} className="select-none">
              <div
                role="option"
                aria-selected={isSelected}
                tabIndex={0}
                onClick={() => {
                  onSelect(notebook.id)
                  if (!searchQuery) onClose()
                }}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelect(notebook.id)
                    if (!searchQuery) onClose()
                  }
                }}
                className={cn(
                  'group flex h-8 cursor-pointer items-center gap-2 rounded-lg pe-2 ps-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  isSelected
                    ? 'bg-accent font-medium text-foreground'
                    : 'text-foreground hover:bg-accent/70',
                )}
              >
                <div className="flex w-5 shrink-0 items-center justify-center">
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={(e) => toggleExpand(e, notebook.id)}
                      aria-expanded={isExpanded}
                      className="flex size-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                    >
                      {isExpanded ? (
                        <ChevronDown size={12} />
                      ) : (
                        <ChevronRight size={12} className="rtl:-scale-x-100" />
                      )}
                    </button>
                  ) : null}
                </div>

                {/* Notebook colour dot */}
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-[3px]"
                  style={{ background: getNotebookHue(notebook).solid }}
                />

                <span className="min-w-0 flex-1 truncate text-[13px]" dir="auto">
                  {notebook.name}
                </span>

                {isSelected && <Check size={14} className="shrink-0 text-foreground" aria-hidden />}
              </div>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    {renderTree(notebook.id, level + 1)}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98 }}
      transition={{ duration: 0.15 }}
      style={style}
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground',
        'shadow-[0_24px_60px_-22px_rgb(36_30_24/0.34),0_2px_8px_-2px_rgb(36_30_24/0.08)] dark:shadow-[0_24px_60px_-22px_rgb(0_0_0/0.75)]',
        className,
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="shrink-0 border-b border-border p-2">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            autoFocus
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-9 w-full rounded-lg bg-transparent pe-3 ps-9 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:bg-muted/60"
          />
        </div>
      </div>

      <div role="listbox" className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-1.5">
        {showGeneralNotes && onSelectGeneralNotes && (
          <button
            type="button"
            onClick={() => {
              onSelectGeneralNotes()
              onClose()
            }}
            className="mb-1 flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg pe-2 ps-1 text-foreground transition-colors hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span
              className="flex w-5 shrink-0 items-center justify-center text-muted-foreground"
              aria-hidden
            >
              <Inbox size={14} />
            </span>
            <span className="flex-1 truncate text-start text-[13px]">{generalNotesLabel}</span>
          </button>
        )}
        {renderTree(null)}
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-border bg-surface-subtle px-3 py-2">
        {footerLabel ? (
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {footerLabel}
          </span>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onClose}
          className="rounded-full px-2.5 py-1 text-xs font-medium text-body-ink transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {closeLabel}
        </button>
      </div>
    </motion.div>
  )
}
