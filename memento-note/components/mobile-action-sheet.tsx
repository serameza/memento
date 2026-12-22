'use client'

import React, { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { Editor } from '@tiptap/core'
import {
  Trash2,
  Copy,
  FileText,
  Lightbulb,
  Scissors,
  Wand2,
  X,
  Quote,
  Heading1,
  Heading2,
  Heading3,
} from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { toast } from 'sonner'

type MobileActionSheetProps = {
  editor: Editor | null
  isOpen: boolean
  onClose: () => void
}

export function MobileActionSheet({ editor, isOpen, onClose }: MobileActionSheetProps) {
  const { t } = useLanguage()
  const sheetRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    function handleClickOutside(e: MouseEvent) {
      if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen, onClose])

  if (!isOpen || !editor) return null

  const handleSelectAllBlock = () => {
    const { from } = editor.state.selection
    const $pos = editor.state.doc.resolve(from)
    const depth = $pos.depth
    if (depth === 0) return

    const start = $pos.start(1)
    const end = $pos.end(1)

    editor.chain().focus().setTextSelection({ from: start, to: end }).run()
    toast.success(t('richTextEditor.blockSelected'))
    onClose()
  }

  const handleDuplicateBlock = () => {
    const { from } = editor.state.selection
    const $pos = editor.state.doc.resolve(from)
    const depth = $pos.depth
    if (depth === 0) return

    const start = $pos.before(1)
    const end = $pos.after(1)
    const nodeText = editor.state.doc.slice(start, end)

    editor.chain().focus().insertContentAt(end, nodeText.content.toJSON()).run()
    toast.success(t('richTextEditor.blockDuplicated'))
    onClose()
  }

  const handleDeleteBlock = () => {
    const { from } = editor.state.selection
    const $pos = editor.state.doc.resolve(from)
    const depth = $pos.depth
    if (depth === 0) return

    const start = $pos.before(1)
    const end = $pos.after(1)
    editor.chain().focus().deleteRange({ from: start, to: end }).run()
    toast.success(t('richTextEditor.blockDeleted'))
    onClose()
  }

  // Opens the note's AI panel, which runs the action and shows a preview before anything changes.
  const handleAiAction = (action: 'clarify' | 'shorten' | 'improve') => {
    onClose()
    window.dispatchEvent(
      new CustomEvent('memento-open-ai', { detail: { tab: 'actions', run: action } }),
    )
  }

  return createPortal(
    <div className="mobile-action-sheet-overlay">
      <div ref={sheetRef} className="mobile-action-sheet-content">
        <div className="mobile-action-sheet-header">
          <div className="drag-indicator"></div>
          <button
            type="button"
            className="close-btn"
            onClick={onClose}
            aria-label={t('general.close')}
          >
            <X size={20} />
          </button>
        </div>

        <div className="mobile-action-sheet-body">
          {/* Section 1 : Actions de bloc */}
          <div className="mobile-action-sheet-section">
            <h4 className="section-title">{t('mobile.blockActions')}</h4>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" className="action-tile-btn" onClick={handleSelectAllBlock}>
                <FileText size={20} className="text-brand-accent" />
                <span>{t('mobile.selectAll')}</span>
              </button>
              <button type="button" className="action-tile-btn" onClick={handleDuplicateBlock}>
                <Copy size={20} className="text-success" />
                <span>{t('mobile.duplicate')}</span>
              </button>
              <button
                type="button"
                className="action-tile-btn text-destructive"
                onClick={handleDeleteBlock}
              >
                <Trash2 size={20} className="text-destructive" />
                <span>{t('mobile.delete')}</span>
              </button>
            </div>
          </div>

          {/* Section 2 : IA Note */}
          <div className="mobile-action-sheet-section">
            <h4 className="section-title">{t('mobile.aiNote')}</h4>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                className="action-tile-btn"
                onClick={() => handleAiAction('improve')}
              >
                <Wand2 size={18} className="text-ai animate-pulse" />
                <span className="text-xs">{t('richTextEditor.slashImprove')}</span>
              </button>
              <button
                type="button"
                className="action-tile-btn"
                onClick={() => handleAiAction('clarify')}
              >
                <Lightbulb size={18} className="text-warning" />
                <span className="text-xs">{t('richTextEditor.slashClarify')}</span>
              </button>
              <button
                type="button"
                className="action-tile-btn"
                onClick={() => handleAiAction('shorten')}
              >
                <Scissors size={18} className="text-ai" />
                <span className="text-xs">{t('richTextEditor.slashShorten')}</span>
              </button>
            </div>
          </div>

          {/* Section 3 : Format de bloc */}
          <div className="mobile-action-sheet-section">
            <h4 className="section-title">{t('mobile.convertFormat')}</h4>
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
              <button
                type="button"
                className="format-pill-btn"
                onClick={() => {
                  editor.chain().focus().setParagraph().run()
                  onClose()
                }}
              >
                {t('mobile.paragraph')}
              </button>
              <button
                type="button"
                className="format-pill-btn"
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 1 }).run()
                  onClose()
                }}
              >
                <Heading1 size={14} className="inline mr-1" /> {t('notes.heading1')}
              </button>
              <button
                type="button"
                className="format-pill-btn"
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 2 }).run()
                  onClose()
                }}
              >
                <Heading2 size={14} className="inline mr-1" /> {t('notes.heading2')}
              </button>
              <button
                type="button"
                className="format-pill-btn"
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 3 }).run()
                  onClose()
                }}
              >
                <Heading3 size={14} className="inline mr-1" /> {t('notes.heading3')}
              </button>
              <button
                type="button"
                className="format-pill-btn"
                onClick={() => {
                  editor.chain().focus().toggleBlockquote().run()
                  onClose()
                }}
              >
                <Quote size={14} className="inline mr-1" /> {t('mobile.quote')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
