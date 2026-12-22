'use client'

import React from 'react'
import { FilePlus, FolderPlus, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import { NOTEBOOK_HUES } from '@/lib/theme/notebook-colors'
import { MenuSurface, menuDangerClass, menuItemClass } from './menu-surface'

type NotebookContextMenuProps = {
  x: number
  y: number
  alignEnd?: boolean
  isPinned: boolean
  hueKey: string
  onClose: () => void
  onNewNote: () => void
  onNewSubNotebook: () => void
  onRename: () => void
  onTogglePin: () => void
  onSetColor: (hueKey: string) => void
  onDelete: () => void
}

/**
 * Menu of a notebook row: opened by right-click, the ContextMenu key, Shift+F10 or the "…"
 * button of the row (same menu in all four cases).
 */
export function NotebookContextMenu({
  x,
  y,
  alignEnd,
  isPinned,
  hueKey,
  onClose,
  onNewNote,
  onNewSubNotebook,
  onRename,
  onTogglePin,
  onSetColor,
  onDelete,
}: NotebookContextMenuProps) {
  const { t } = useLanguage()
  const run = (fn: () => void) => () => {
    onClose()
    fn()
  }

  return (
    <MenuSurface
      x={x}
      y={y}
      alignEnd={alignEnd}
      label={t('sidebarNav.notebookActions')}
      onClose={onClose}
    >
      <button type="button" role="menuitem" onClick={run(onNewNote)} className={menuItemClass}>
        <FilePlus size={13} className="text-muted-foreground" />
        <span>{t('notes.newNote')}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={run(onNewSubNotebook)}
        className={menuItemClass}
      >
        <FolderPlus size={13} className="text-muted-foreground" />
        <span>{t('sidebar.newSubNotebook')}</span>
      </button>
      <div className="my-1 border-t border-border" role="separator" />
      <button type="button" role="menuitem" onClick={run(onRename)} className={menuItemClass}>
        <Pencil size={13} className="text-muted-foreground" />
        <span>{t('sidebar.renameNotebook')}</span>
      </button>
      <button type="button" role="menuitem" onClick={run(onTogglePin)} className={menuItemClass}>
        {isPinned ? (
          <>
            <PinOff size={13} className="text-muted-foreground" />
            <span>{t('sidebar.unfreezePinnedNotebook')}</span>
          </>
        ) : (
          <>
            <Pin size={13} className="text-muted-foreground" />
            <span>{t('sidebar.freezePinnedNotebook')}</span>
          </>
        )}
      </button>
      <div className="my-1 border-t border-border" role="separator" />
      <div className="px-3 pb-1.5 pt-1">
        <p className="mb-1.5 text-xs text-muted-foreground" id="notebook-menu-color">
          {t('shell.notebookColor')}
        </p>
        <div className="flex gap-1.5" role="group" aria-labelledby="notebook-menu-color">
          {NOTEBOOK_HUES.map((h) => (
            <button
              key={h.key}
              type="button"
              role="menuitemradio"
              aria-checked={hueKey === h.key}
              aria-label={t(`shell.hue.${h.key}`)}
              title={t(`shell.hue.${h.key}`)}
              onClick={run(() => onSetColor(h.key))}
              className={cn(
                'h-5 w-5 rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 motion-reduce:transition-none',
                hueKey === h.key && 'ring-2 ring-foreground/70 ring-offset-2 ring-offset-popover',
              )}
              style={{ background: h.solid }}
            />
          ))}
        </div>
      </div>
      <div className="my-1 border-t border-border" role="separator" />
      <button type="button" role="menuitem" onClick={run(onDelete)} className={menuDangerClass}>
        <Trash2 size={13} />
        <span>{t('common.delete')}</span>
      </button>
    </MenuSurface>
  )
}
