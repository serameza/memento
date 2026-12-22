'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useLanguage } from '@/lib/i18n'
import { Link2, ImageIcon, Video, Code, FileText, Layout } from 'lucide-react'

type SmartPasteExtendedMenuProps = {
  type: 'url' | 'code'
  text: string
  anchor: { top: number; left: number }
  isImage?: boolean
  isVideo?: boolean
  onLink?: () => void
  onLinkPreview?: () => void
  onImage?: () => void
  onVideo?: () => void
  onCodeBlock?: () => void
  onPlain: () => void
  onClose: () => void
}

export function SmartPasteExtendedMenu({
  type,
  text,
  anchor,
  isImage,
  isVideo,
  onLink,
  onLinkPreview,
  onImage,
  onVideo,
  onCodeBlock,
  onPlain,
  onClose,
}: SmartPasteExtendedMenuProps) {
  const { t } = useLanguage()
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  const menuStyle: React.CSSProperties = {
    position: 'fixed',
    left: anchor.left,
    top: anchor.top + 8,
    zIndex: 9999,
    maxWidth: 340,
    width: '100%',
  }

  if (Number(menuStyle.left) + 340 > window.innerWidth) {
    menuStyle.left = Math.max(8, window.innerWidth - 348)
  }
  // Estimated height, to avoid overflowing the viewport
  const expectedHeight = type === 'url' ? 200 : 140
  if (Number(menuStyle.top) + expectedHeight > window.innerHeight) {
    menuStyle.top = Math.max(8, anchor.top - expectedHeight - 8)
  }

  const shortenedText = text.length > 50 ? `${text.slice(0, 47)}...` : text

  return createPortal(
    <div ref={menuRef} style={menuStyle} className="block-action-menu smart-paste-menu">
      <p className="smart-paste-menu__hint font-semibold">
        {type === 'url'
          ? t('richTextEditor.smartPasteUrlTitle')
          : t('richTextEditor.smartPasteCodeTitle')}
      </p>
      <p className="smart-paste-menu__source text-xs truncate max-w-full" title={text}>
        {shortenedText}
      </p>
      <p className="text-xs text-muted-foreground px-3 mb-2">
        {type === 'url'
          ? t('richTextEditor.smartPasteUrlHint')
          : t('richTextEditor.smartPasteCodeHint')}
      </p>

      {type === 'url' && (
        <>
          <button type="button" className="block-action-item" onClick={onLink}>
            <Link2 size={15} className="text-brand-accent" />
            <span>{t('richTextEditor.smartPasteUrlLink')}</span>
          </button>
          {onLinkPreview && (
            <button type="button" className="block-action-item" onClick={onLinkPreview}>
              <Layout size={15} className="text-ai" />
              <span>{t('richTextEditor.smartPasteUrlPreview')}</span>
            </button>
          )}
          {isImage && onImage && (
            <button type="button" className="block-action-item" onClick={onImage}>
              <ImageIcon size={15} className="text-success" />
              <span>{t('richTextEditor.smartPasteUrlImage')}</span>
            </button>
          )}
          {isVideo && onVideo && (
            <button type="button" className="block-action-item" onClick={onVideo}>
              <Video size={15} className="text-destructive" />
              <span>{t('richTextEditor.smartPasteUrlVideo')}</span>
            </button>
          )}
        </>
      )}

      {type === 'code' && onCodeBlock && (
        <button type="button" className="block-action-item" onClick={onCodeBlock}>
          <Code size={15} className="text-ai" />
          <span>{t('richTextEditor.smartPasteCodeBlock')}</span>
        </button>
      )}

      <button
        type="button"
        className="block-action-item border-t border-border/50 mt-1 pt-1"
        onClick={onPlain}
      >
        <FileText size={15} className="text-muted-foreground" />
        <span>{t('richTextEditor.smartPastePlain')}</span>
      </button>
    </div>,
    document.body,
  )
}
