'use client'

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react'
import { ChevronDown } from 'lucide-react'
import { createPortal } from 'react-dom'
import { AnimatePresence } from 'motion/react'
import {
  getNotebookPickerPosition,
  NotebookHierarchyPanel,
  type NotebookPickerItem,
} from '@/components/notebook-hierarchy-panel'
import { getNotebookHue } from '@/lib/theme/notebook-colors'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'

interface HierarchicalNotebookSelectorProps {
  notebooks: NotebookPickerItem[]
  selectedId: string | null
  onSelect: (id: string) => void
  className?: string
  placeholder?: string
  dropUp?: boolean
  size?: 'default' | 'sm'
}

export function HierarchicalNotebookSelector({
  notebooks,
  selectedId,
  onSelect,
  className = '',
  placeholder = 'Select a notebook...',
  dropUp = false,
  size = 'default',
}: HierarchicalNotebookSelectorProps) {
  const { t } = useLanguage()
  const [isOpen, setIsOpen] = useState(false)
  const triggerRef = useRef<HTMLDivElement>(null)
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties | undefined>()

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return
    setPanelStyle(
      getNotebookPickerPosition(triggerRef.current.getBoundingClientRect(), {
        preferDropUp: dropUp,
      }),
    )
  }, [dropUp])

  useEffect(() => {
    if (!isOpen) {
      setPanelStyle(undefined)
      return
    }
    updatePosition()
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [isOpen, updatePosition])

  const selectedNotebook = notebooks.find((nb) => nb.id === selectedId)

  const path = useMemo(() => {
    if (!selectedNotebook) return []
    const trail: typeof notebooks = []
    let current: (typeof notebooks)[0] | undefined = selectedNotebook
    while (current) {
      trail.unshift(current)
      if (!current.parentId) break
      const parent = notebooks.find((nb) => nb.id === current!.parentId)
      if (!parent) break
      current = parent
    }
    return trail
  }, [selectedNotebook, notebooks])

  return (
    <div className={`relative ${className}`}>
      <div
        ref={triggerRef}
        role="button"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setIsOpen((prev) => !prev)
          }
        }}
        className={cn(
          'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background text-foreground outline-none transition-[border-color,box-shadow] duration-150 hover:border-foreground/15 focus-visible:ring-2 focus-visible:ring-ring',
          size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-10 px-3.5 text-sm',
        )}
      >
        {/* Dot of the chosen notebook (neutral while nothing is chosen) */}
        <span
          aria-hidden
          className={cn(
            'size-2 shrink-0 rounded-[3px]',
            !selectedNotebook && 'border border-muted-foreground/60',
          )}
          style={
            selectedNotebook ? { background: getNotebookHue(selectedNotebook).solid } : undefined
          }
        />
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {path.length > 0 ? (
            <div className="flex min-w-0 items-center gap-1.5 truncate">
              {path.map((item, i) => (
                <React.Fragment key={item.id}>
                  {i > 0 && (
                    <span className="text-xs text-muted-foreground" aria-hidden>
                      /
                    </span>
                  )}
                  <span
                    className={cn(
                      'truncate',
                      i === path.length - 1
                        ? 'font-medium text-foreground'
                        : 'text-muted-foreground',
                    )}
                    dir="auto"
                  >
                    {item.name}
                  </span>
                </React.Fragment>
              ))}
            </div>
          ) : (
            <span className="truncate text-muted-foreground">{placeholder}</span>
          )}
        </div>
        <ChevronDown
          size={14}
          aria-hidden
          className={cn(
            'shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none',
            isOpen && 'rotate-180',
          )}
        />
      </div>

      {isOpen &&
        typeof window !== 'undefined' &&
        panelStyle &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[9998]" onClick={() => setIsOpen(false)} aria-hidden />
            <AnimatePresence>
              <NotebookHierarchyPanel
                key="hierarchical-notebook-selector"
                notebooks={notebooks}
                selectedId={selectedId}
                onSelect={(id) => {
                  onSelect(id)
                  setIsOpen(false)
                }}
                onClose={() => setIsOpen(false)}
                searchPlaceholder={placeholder}
                footerLabel={t('appViews.wizards.notebookCount', {
                  count: notebooks.filter((nb) => !nb.trashedAt).length,
                })}
                closeLabel={t('general.close')}
                style={panelStyle}
              />
            </AnimatePresence>
          </>,
          document.body,
        )}
    </div>
  )
}
