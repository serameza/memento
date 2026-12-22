'use client'

import React from 'react'
import { ExternalLink, FolderInput, FileText, Pin, PinOff, Trash2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { MenuSurface, menuDangerClass, menuItemClass } from './menu-surface'

type NoteContextMenuProps = {
  x: number
  y: number
  isPinned: boolean
  onClose: () => void
  onOpen: () => void
  onOpenNewTab: () => void
  onTogglePin: () => void
  onMove: () => void
  onTrash: () => void
}

/**
 * Right-click menu of a note row. Same look as the notebook menu (popover surface, 13px items).
 * The surface (portal, viewport clamping, keyboard) lives in `MenuSurface`.
 */
export function NoteContextMenu({
  x,
  y,
  isPinned,
  onClose,
  onOpen,
  onOpenNewTab,
  onTogglePin,
  onMove,
  onTrash,
}: NoteContextMenuProps) {
  const { t } = useLanguage()

  const run = (fn: () => void) => () => {
    onClose()
    fn()
  }

  return (
    <MenuSurface x={x} y={y} label={t('sidebarNav.noteActions')} onClose={onClose}>
      <button type="button" role="menuitem" onClick={run(onOpen)} className={menuItemClass}>
        <FileText size={13} className="text-muted-foreground" />
        <span>{t('sidebarNav.open')}</span>
      </button>
      <button type="button" role="menuitem" onClick={run(onOpenNewTab)} className={menuItemClass}>
        <ExternalLink size={13} className="text-muted-foreground" />
        <span>{t('sidebarNav.openNewTab')}</span>
      </button>
      <div className="my-1 border-t border-border" role="separator" />
      <button type="button" role="menuitem" onClick={run(onTogglePin)} className={menuItemClass}>
        {isPinned ? (
          <>
            <PinOff size={13} className="text-muted-foreground" />
            <span>{t('sidebarNav.unpin')}</span>
          </>
        ) : (
          <>
            <Pin size={13} className="text-muted-foreground" />
            <span>{t('sidebarNav.pin')}</span>
          </>
        )}
      </button>
      <button type="button" role="menuitem" onClick={run(onMove)} className={menuItemClass}>
        <FolderInput size={13} className="text-muted-foreground" />
        <span>{t('sidebarNav.moveTo')}</span>
      </button>
      <div className="my-1 border-t border-border" role="separator" />
      <button type="button" role="menuitem" onClick={run(onTrash)} className={menuDangerClass}>
        <Trash2 size={13} />
        <span>{t('sidebarNav.moveToTrash')}</span>
      </button>
    </MenuSurface>
  )
}
