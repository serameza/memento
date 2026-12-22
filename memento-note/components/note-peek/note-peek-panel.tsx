'use client'

import { type ReactNode } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'motion/react'
import { X, Maximize2, Loader2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import type { Note } from '@/lib/types'
import { NotePeekContent } from './note-peek-content'
import { textDirection } from '@/lib/i18n/languages'

interface NotePeekPanelProps {
  note: Note | null
  blockId?: string
  loading?: boolean
  mode: 'overlay' | 'inline'
  onClose: () => void
  onOpenFully?: (note: Note) => void
  labelKey?: string
  renderContent?: (note: Note, blockId?: string) => ReactNode
}

export function NotePeekPanel({
  note,
  blockId,
  loading = false,
  mode,
  onClose,
  onOpenFully,
  labelKey = 'notePeek.label',
  renderContent,
}: NotePeekPanelProps) {
  const { t, language } = useLanguage()
  const isRtl = textDirection(language) === 'rtl'
  const prefersReducedMotion = useReducedMotion()
  const isOpen = note !== null || loading

  const spring = prefersReducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 340, damping: 34 }

  const content = (
    <>
      <div className="shrink-0 px-5 py-3 flex items-center justify-between gap-3 border-b border-border bg-card/80 backdrop-blur-sm">
        <span className="text-xs font-bold text-concrete truncate">
          {loading ? t('notePeek.loading') : note?.title || t('notePeek.untitled')}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {onOpenFully && note && (
            <button
              onClick={() => onOpenFully(note)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold tracking-wide text-brand-accent hover:bg-brand-accent/10 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent/50 focus-visible:outline-none"
              title={t('notePeek.openFullyHelp')}
              aria-label={t('notePeek.openFully')}
            >
              <Maximize2 size={12} />
            </button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            className="text-concrete hover:text-foreground"
            aria-label={t('notePeek.close')}
          >
            <X size={16} className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="animate-spin text-brand-accent/40" size={28} />
          </div>
        ) : note ? (
          <div className="max-w-2xl mx-auto w-full px-6 sm:px-8 py-8 pb-24">
            {renderContent ? (
              renderContent(note, blockId)
            ) : (
              <>
                <h2 className="text-xl font-reading font-medium text-ink dark:text-dark-ink mb-6">
                  {note.title || t('notePeek.untitled')}
                </h2>
                <NotePeekContent note={note} />
              </>
            )}
          </div>
        ) : null}
      </div>
    </>
  )

  if (mode === 'overlay') {
    return (
      <AnimatePresence>
        {isOpen && (
          <motion.aside
            key="note-peek-overlay"
            initial={{ x: isRtl ? '-100%' : '100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: isRtl ? '-100%' : '100%', opacity: 0 }}
            transition={spring}
            className={`fixed top-0 ${isRtl ? 'left-0' : 'right-0'} z-[80] h-full w-full sm:w-[min(50vw,640px)] bg-background flex flex-col overflow-hidden shadow-2xl ${isRtl ? 'border-r' : 'border-l'} border-border`}
            role="dialog"
            aria-modal="true"
            aria-label={t(labelKey)}
          >
            {content}
          </motion.aside>
        )}
      </AnimatePresence>
    )
  }

  // inline mode
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          key="note-peek-inline"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 'min(50vw, 720px)', opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={spring}
          className={`shrink-0 h-full min-h-0 bg-background flex flex-col overflow-hidden z-40 ${
            isRtl
              ? 'border-r border-border shadow-[4px_0_24px_-12px_rgba(0,0,0,0.12)]'
              : 'border-l border-border shadow-[-4px_0_24px_-12px_rgba(0,0,0,0.12)]'
          }`}
          aria-label={t(labelKey)}
        >
          {content}
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
