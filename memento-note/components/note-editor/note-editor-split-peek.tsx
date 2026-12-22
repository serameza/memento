'use client'

import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { X, Maximize2, LayoutGrid } from 'lucide-react'
import type { Note } from '@/lib/types'
import { useLanguage } from '@/lib/i18n'
import { NoteEditorProvider, useNoteEditorContext } from './note-editor-context'
import { NoteTitleBlock } from './note-title-block'
import { NoteContentArea } from './note-content-area'
import { dateTextDirection, formatNoteCalendarDate } from '@/lib/utils/format-localized-date'

interface NoteEditorSplitPeekProps {
  note: Note
  blockId?: string
  onClose: () => void
  onOpenFully: () => void
  onBackToDashboard?: () => void
}

function PeekEditorBody({ blockId }: { blockId?: string }) {
  const { note } = useNoteEditorContext()
  const { t, language } = useLanguage()
  const dateDir = dateTextDirection(language)
  const scrollRootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!blockId) return
    const timer = window.setTimeout(() => {
      const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(blockId) : blockId
      const el = scrollRootRef.current?.querySelector(`[data-id="${escaped}"]`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 450)
    return () => window.clearTimeout(timer)
  }, [blockId, note.id])

  return (
    <div ref={scrollRootRef} className="flex-1 min-h-0 overflow-y-auto">
      <div className="mx-auto w-full max-w-[720px] space-y-6 px-6 pb-24 pt-8 sm:px-10">
        <p
          className="text-xs tabular-nums text-muted-foreground"
          dir={dateDir}
          lang={language === 'fa' ? 'fa' : language === 'ar' ? 'ar' : undefined}
          suppressHydrationWarning
        >
          {formatNoteCalendarDate(note.contentUpdatedAt, language)}
        </p>
        <NoteTitleBlock />
        <div className="w-full">
          <NoteContentArea />
        </div>
        <p className="border-t border-border pt-4 text-xs text-muted-foreground">
          {t('notePeek.readOnlyHint')}
        </p>
      </div>
    </div>
  )
}

export function NoteEditorSplitPeek({
  note,
  blockId,
  onClose,
  onOpenFully,
  onBackToDashboard,
}: NoteEditorSplitPeekProps) {
  const { t } = useLanguage()

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 'min(50vw, 720px)', opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 340, damping: 34 }}
      className="z-40 flex h-full min-h-0 shrink-0 flex-col overflow-hidden border-s border-border bg-background"
      aria-label={t('notePeek.panelLabel')}
    >
      <NoteEditorProvider note={note} readOnly fullPage>
        <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-3">
          <span className="truncate ps-1 text-xs font-medium text-muted-foreground">
            {t('notePeek.label')}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {onBackToDashboard && (
              <button
                type="button"
                onClick={onBackToDashboard}
                className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LayoutGrid className="size-3.5" />
                {t('notes.backToHome')}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenFully}
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={t('notePeek.openFullyHelp')}
            >
              <Maximize2 className="size-3.5" />
              {t('notePeek.openFully')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={t('notePeek.close')}
              aria-label={t('notePeek.close')}
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
        <PeekEditorBody blockId={blockId} />
      </NoteEditorProvider>
    </motion.aside>
  )
}
