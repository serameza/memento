'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { editorBackLabelKey, resolveEditorBackKind } from '@/lib/editor/editor-back-context'
import { useNoteEditorContext } from './note-editor-context'
import { LabelManager } from '@/components/label-manager'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import {
  Palette,
  Image as ImageIcon,
  Bell,
  Eye,
  Link as LinkIcon,
  Sparkles,
  Maximize2,
  Copy,
  ArrowLeft,
  PanelRight,
  Loader2,
  Save,
  MoreHorizontal,
  Trash2,
  LogOut,
  Wand2,
  Share2,
  Wind,
  Paperclip,
  FileDown,
  FileUp,
  Mic,
  MicOff,
  Printer,
  Globe,
  Minimize2,
  Pin,
  PinOff,
  FolderInput,
} from 'lucide-react'
import { useEditorWidth } from '@/hooks/use-editor-width'
import { localeForLanguage } from '@/components/dashboard-today-format'
import { notePermalink } from '@/lib/navigation/open-note'
import { FlashcardGenerateDialog } from '@/components/flashcards/flashcard-generate-dialog'
import { NoteShareDialog } from './note-share-dialog'
import { InteractivePagePublishDialog } from '@/components/interactive-page/interactive-page-publish-dialog'
import { deleteNote, leaveSharedNote } from '@/app/actions/notes'
import { ConfirmDeleteNoteDialog } from '@/components/confirm-delete-note-dialog'
import { showNoteTrashedToast } from '@/lib/notes/trash-toast'
import { emitNoteChange } from '@/lib/note-change-sync'
import { useLanguage } from '@/lib/i18n'
import { NOTE_COLORS, NoteColor } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useEchoConnections } from '@/lib/ai/echo-connections-client'
import { useVoiceTranscription } from '@/hooks/use-voice-transcription'
import { toast } from 'sonner'
import {
  tiptapHTMLToMarkdown,
  markdownToHTML,
  extractMarkdownTitle,
} from '@/lib/editor/markdown-export'
import { getCalloutColors } from '@/lib/editor/callout-colors'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { useShowLabs } from '@/context/labs-context'
import { PublishDialog, type PublishStateChange } from '@/components/publish/publish-dialog'
import type { ArticleTheme } from '@/lib/publish/article-types'
import { notebookHueFor, notebookTrail } from './notebook-trail'
import { HEADER_ICON_BTN } from './header-styles'
import { NotebookSwitcherPopover } from './notebook-switcher-popover'
import { NotePrevNext } from './note-prev-next'
import {
  useEditorNoteNav,
  useRecordOpenedNote,
  useSaveBeforeTabChange,
} from './use-editor-note-nav'
import { MoveToNotebookPickerPortal } from '@/components/move-to-notebook-picker'
import { setNotePinned } from '@/lib/navigation/note-actions'

interface NoteEditorToolbarProps {
  mode: 'fullPage' | 'dialog'
  onClose: () => void
  onToggleAttachments?: () => void
  attachmentsCount?: number
  /** Full page: the reading column is scrolled (the header shows its bottom rule). */
  scrolled?: boolean
  /** Full page, note without a cover but with images: opens the cover picker. */
  onAddCover?: () => void
}

export function NoteEditorToolbar({
  mode,
  onClose,
  onToggleAttachments,
  attachmentsCount,
  scrolled = false,
  onAddCover,
}: NoteEditorToolbarProps) {
  const { state, actions, note, readOnly, fullPage, notebooks, fileInputRef, richTextEditorRef } =
    useNoteEditorContext()
  // Same request as the inspector (cached): related notes show on the inspector button.
  // No request while the AI consent is missing (the server would answer 403).
  const { requestAiConsent, hasSuggestions } = useAiConsent()
  const echoConnections = useEchoConnections(
    note.id,
    fullPage && !readOnly && hasSuggestions,
    state.lastSavedAt?.getTime() ?? null,
  )
  const echoCount = echoConnections?.length ?? 0
  const { t, language } = useLanguage()
  const showLabs = useShowLabs()
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const backKind = resolveEditorBackKind(pathname, searchParams)
  const backLabel = t(editorBackLabelKey(backKind))
  const [isConverting, setIsConverting] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [flashcardsOpen, setFlashcardsOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [editorWidth, setEditorWidth] = useEditorWidth()
  const [interactivePageOpen, setInteractivePageOpen] = useState(false)
  const [interactivePageContent, setInteractivePageContent] = useState('')
  const [publishMeta, setPublishMeta] = useState({
    isPublic: Boolean(note.isPublic),
    slug: note.publicSlug ?? null,
    template: (note.publishedTemplate as string | null) ?? null,
  })
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  // Navigation: record the note in "Recent" and the tabs, leave it with edits saved, pin, move.
  useRecordOpenedNote(mode === 'fullPage')
  useSaveBeforeTabChange(mode === 'fullPage')
  const { openNote, openNotebook, moveCurrentNote } = useEditorNoteNav()
  const [pinned, setPinned] = useState(Boolean(note.isPinned))
  useEffect(() => {
    setPinned(Boolean(note.isPinned))
  }, [note.id, note.isPinned])
  const [moveOpen, setMoveOpen] = useState(false)
  const moveAnchorRef = useRef<HTMLElement | null>(null)
  const moreButtonRef = useRef<HTMLButtonElement>(null)
  const handleTogglePin = async () => {
    const next = !pinned
    setPinned(next)
    try {
      await setNotePinned(note.id, next)
    } catch {
      setPinned(!next)
      toast.error(t('general.error'))
    }
  }
  const [moveAlign, setMoveAlign] = useState<'start' | 'end'>('end')
  const openMovePicker = (anchor: HTMLElement | null, align: 'start' | 'end') => {
    moveAnchorRef.current = anchor
    setMoveAlign(align)
    setMoveOpen(true)
  }

  useEffect(() => {
    setPublishMeta({
      isPublic: Boolean(note.isPublic),
      slug: note.publicSlug ?? null,
      template: (note.publishedTemplate as string | null) ?? null,
    })
  }, [note.id, note.isPublic, note.publicSlug, note.publishedTemplate])

  const undoSnapshotRef = useRef<{ content: string; isMarkdown: boolean } | null>(null)

  // ── Voice transcription ──────────────────────────────────────────────────
  const handleTranscript = useCallback(
    (text: string) => {
      const editor = richTextEditorRef?.current?.getEditor()
      if (editor) {
        editor
          .chain()
          .focus()
          .insertContent(' ' + text)
          .run()
      }
    },
    [richTextEditorRef],
  )

  const {
    state: voiceState,
    toggle: toggleVoice,
    isSupported: voiceSupported,
  } = useVoiceTranscription({
    lang: localeForLanguage(language),
    onTranscript: handleTranscript,
    onError: (message) => {
      toast.error(message)
    },
  })

  // ── Markdown export ───────────────────────────────────────────────────────
  const handleExportMarkdown = () => {
    try {
      const editor = richTextEditorRef?.current?.getEditor()
      if (!editor) {
        toast.error(t('richTextEditor.markdownExportError'))
        return
      }
      const html = editor.getHTML()
      const title = state.title || note.title || 'note'
      const titleLine = title ? `# ${title}\n\n` : ''
      const markdown = titleLine + tiptapHTMLToMarkdown(html)
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${
        title
          .replace(/[^a-z0-9\-_\s]/gi, '')
          .trim()
          .replace(/\s+/g, '-') || 'note'
      }.md`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      toast.success(t('richTextEditor.markdownExportSuccess'))
    } catch {
      toast.error(t('richTextEditor.markdownExportError'))
    }
  }

  const handleExportPdf = async () => {
    const editor = richTextEditorRef?.current?.getEditor()
    if (!editor) return
    const title = state.title || note.title || 'Note'

    toast.loading(t('richTextEditor.pdfExportLoading'), {
      id: 'pdf-export',
    })

    try {
      const editorEl = document.querySelector('.ProseMirror') as HTMLElement
      if (!editorEl) throw new Error('Editor not found')

      // Clone the editor DOM to process it for print
      const clone = editorEl.cloneNode(true) as HTMLElement

      // Remove all action buttons, toolbars, and UI elements
      clone
        .querySelectorAll(
          'button, .drag-handle, [contenteditable="false"], .opacity-0, .group-hover\\:opacity-100',
        )
        .forEach((el) => el.remove())
      // Remove remaining UI controls (block action icons with tooltips) regardless of
      // UI language — keep user content that may carry a title (links, abbreviations).
      clone.querySelectorAll('[title]').forEach((el) => {
        const tag = el.tagName.toLowerCase()
        if (tag !== 'a' && tag !== 'abbr') el.remove()
      })

      // Render KaTeX equations properly
      const katex = (await import('katex')).default
      clone.querySelectorAll('.math-equation-block').forEach((el) => {
        const latex = el.getAttribute('data-latex') || el.textContent || ''
        try {
          el.innerHTML = katex.renderToString(latex, { displayMode: true, throwOnError: false })
        } catch {
          // keep the raw formula in the PDF
        }
      })
      clone.querySelectorAll('.inline-math').forEach((el) => {
        const latex = el.getAttribute('data-latex') || el.textContent || ''
        try {
          el.innerHTML = katex.renderToString(latex, { displayMode: false, throwOnError: false })
        } catch {
          // keep the raw formula in the PDF
        }
      })

      // Force show all toggle content
      clone.querySelectorAll('[class*="hidden"]').forEach((el) => {
        ;(el as HTMLElement).style.display = 'block'
      })

      // Apply callout colors as inline styles (Tailwind classes won't work in print window)
      clone.querySelectorAll('[data-callout-type]').forEach((el) => {
        const type = el.getAttribute('data-callout-type')
        const { bg, border } = getCalloutColors(type)
        const inner = el.querySelector('div') as HTMLElement | null
        if (inner) {
          inner.style.background = bg
          inner.style.borderColor = border
        }
      })

      const cloneHtml = clone.innerHTML

      const printWindow = window.open('', '_blank')
      if (!printWindow) {
        toast.error(t('richTextEditor.pdfExportBlocked'), { id: 'pdf-export' })
        return
      }

      printWindow.document
        .write(`<!DOCTYPE html><html dir="auto"><head><meta charset="utf-8"><title>${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>
      <link rel="stylesheet" href="${window.location.origin}/vendor/katex/katex.min.css">
      <style>
        @page { margin: 1.5cm; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 720px; margin: 0 auto; line-height: 1.7; color: #1a1a1a; font-size: 14px; }
        h1 { font-size: 1.8em; border-bottom: 2px solid #e5e5e5; padding-bottom: 0.3em; margin-bottom: 0.5em; }
        h2 { font-size: 1.4em; margin-top: 1.5em; }
        h3 { font-size: 1.2em; margin-top: 1.2em; }
        p { margin: 0.6em 0; }
        ul, ol { padding-left: 1.5em; }
        li { margin: 0.3em 0; }
        blockquote { border-left: 3px solid #d4d4d4; padding-left: 1em; color: #555; font-style: italic; margin: 0.8em 0; }
        pre { background: #f5f5f5; padding: 0.8em; border-radius: 6px; overflow-x: auto; font-size: 13px; }
        code { font-family: 'SF Mono', Menlo, monospace; }
        table { border-collapse: collapse; width: 100%; margin: 1em 0; }
        th, td { border: 1px solid #ddd; padding: 0.5em 0.8em; text-align: left; }
        th { background: #f5f5f5; font-weight: 600; }
        img { max-width: 100%; height: auto; border-radius: 4px; }
        .callout-block { padding: 0.8em 1em; border-radius: 8px; border-left: 4px solid; margin: 0.8em 0; }
        .callout-block[data-callout-type="info"] { background: #eff6ff; border-color: #3b82f6; }
        .callout-block[data-callout-type="warning"] { background: #fffbeb; border-color: #f59e0b; }
        .callout-block[data-callout-type="tip"] { background: #faf5ff; border-color: #8b5cf6; }
        .callout-block[data-callout-type="success"] { background: #f0fdf4; border-color: #22c55e; }
        .callout-block[data-callout-type="danger"] { background: #fef2f2; border-color: #ef4444; }
        .toggle-block { border: 1px solid #e5e5e5; border-radius: 8px; margin: 0.8em 0; overflow: hidden; }
        .toggle-block > div:first-child { background: #f9f9f9; padding: 0.5em 0.8em; font-weight: 600; font-size: 0.85em; }
        .toggle-content { padding: 0.5em 0.8em; }
        .columns-block { display: flex; gap: 16px; margin: 0.8em 0; }
        .columns-block > div { flex: 1; }
        .math-equation-block { margin: 1em 0; text-align: center; }
        .outline-block { border: 1px solid #e5e5e5; border-radius: 8px; padding: 0.8em; margin: 1em 0; }
        .link-preview-block { border: 1px solid #e5e5e5; border-radius: 8px; overflow: hidden; margin: 0.8em 0; }
        .link-preview-searchable { display: none !important; }
        a { color: #A47148; text-decoration: none; }
        a:hover { text-decoration: underline; }
        @media print { body { margin: 0; max-width: 100%; } }
      </style></head><body><h1>${title}</h1>${cloneHtml}</body></html>`)
      printWindow.document.close()

      setTimeout(() => {
        printWindow.focus()
        printWindow.print()
        toast.success(t('richTextEditor.pdfExportSuccess'), { id: 'pdf-export' })
      }, 800)
    } catch (e: any) {
      toast.error(e.message || t('general.error'), { id: 'pdf-export' })
    }
  }

  // ── Markdown import ───────────────────────────────────────────────────────
  const openMarkdownImport = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.md,text/markdown'
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = (ev) => {
        try {
          const md = ev.target?.result as string
          const html = markdownToHTML(md)
          const extractedTitle = extractMarkdownTitle(md)
          const editor = richTextEditorRef?.current?.getEditor()
          if (editor) editor.commands.setContent(html)
          actions.setContent(html)
          if (extractedTitle) actions.setTitle(extractedTitle)
          toast.success(t('richTextEditor.markdownImportSuccess'))
        } catch {
          toast.error(t('richTextEditor.markdownExportError'))
        }
      }
      reader.readAsText(file)
    }
    input.click()
  }

  const [generatingExercises, setGeneratingExercises] = useState(false)

  // The publish dialog saves pending edits first: the preview and the published snapshot both read the saved note.
  const latestEditor = useRef({ state, actions })
  latestEditor.current = { state, actions }
  const ensureNoteSaved = useCallback(async (): Promise<boolean> => {
    const { state: s, actions: a } = latestEditor.current
    if (s.isSaving) return true
    return a.flushPendingEdits()
  }, [])

  const handlePublishStateChange = (next: PublishStateChange) => {
    const template: ArticleTheme | null = next.theme
    setPublishMeta({ isPublic: next.isPublic, slug: next.isPublic ? next.slug : null, template })
    emitNoteChange({
      type: 'updated',
      note: {
        ...note,
        isPublic: next.isPublic,
        publicSlug: next.isPublic ? next.slug : null,
        publishedTemplate: template,
      },
    })
  }

  const handleArticleCreated = (created: {
    noteId: string
    notebookId: string | null
    title: string | null
  }) => {
    emitNoteChange({
      type: 'created',
      note: {
        ...note,
        id: created.noteId,
        title: created.title ?? '',
        content: '<p></p>',
        isPublic: false,
        publicSlug: null,
      } as any,
    })
    toast.success(t('publishDialog.aiArticleDone'), { duration: 9000 })
    void openNote(created.noteId, created.notebookId ?? note.notebookId ?? null)
  }

  const handlePublishInteractivePage = async () => {
    const consented = await requestAiConsent()
    if (!consented) return
    if (state.isDirty && !state.isSaving) {
      await actions.handleSaveInPlace()
    }
    const html =
      richTextEditorRef?.current?.getEditor()?.getHTML?.() || state.content || note.content || ''
    setInteractivePageContent(html)
    setPublishOpen(false)
    setInteractivePageOpen(true)
  }

  const handleGenerateExercises = async () => {
    if (generatingExercises) return
    const consented = await requestAiConsent()
    if (!consented) return
    setGeneratingExercises(true)
    try {
      const res = await fetch('/api/ai/generate-exercises', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId: note.id, count: 5, language }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || t('ai.genericError'))
      } else if (data.note) {
        emitNoteChange({
          type: 'created',
          note: { ...note, id: data.note.id, title: data.note.title, content: '<p></p>' } as any,
        })
        toast.success(
          t('richTextEditor.exercisesNoteCreated', { count: String(data.count ?? '') }),
          {
            action: {
              label: t('richTextEditor.openExercises'),
              onClick: () => {
                window.location.href = notePermalink(data.note.id)
              },
            },
          },
        )
      }
    } catch (e: any) {
      toast.error(e.message || t('general.error'))
    } finally {
      setGeneratingExercises(false)
    }
  }

  // Study tools live in the AI panel ("Revise"); it asks the editor to run them.
  const handleGenerateExercisesRef = useRef(handleGenerateExercises)
  handleGenerateExercisesRef.current = handleGenerateExercises
  useEffect(() => {
    if (readOnly) return
    const onStudy = (e: Event) => {
      const kind = (e as CustomEvent<{ kind?: 'flashcards' | 'exercises' }>).detail?.kind
      if (kind === 'flashcards') setFlashcardsOpen(true)
      else if (kind === 'exercises') void handleGenerateExercisesRef.current()
    }
    window.addEventListener('memento-study', onStudy)
    return () => window.removeEventListener('memento-study', onStudy)
  }, [readOnly])

  const handleConvertToRichtext = async () => {
    if (isConverting || !state.content.trim()) return
    setIsConverting(true)

    const snapshot = { content: state.content, isMarkdown: state.isMarkdown }
    undoSnapshotRef.current = snapshot

    try {
      let html: string
      if (state.isMarkdown) {
        const { markdownToHtml } = await import('@/lib/markdown-to-html')
        html = markdownToHtml(state.content)
      } else {
        html = state.content
          .split(/\n{2,}/)
          .map((para) => `<p>${para.trim().replace(/\n/g, '<br />')}</p>`)
          .join('')
      }
      actions.convertToRichText(html)

      toast.success(t('notes.convertedToRichText'), {
        duration: 8000,
        action: {
          label: t('notes.undo'),
          onClick: () => {
            const snap = undoSnapshotRef.current
            if (!snap) return
            actions.setContent(snap.content)
            if (snap.isMarkdown) actions.setIsMarkdown(true)
            undoSnapshotRef.current = null
            toast.info(t('ai.undoApplied'))
          },
        },
      })
    } catch {
      toast.error(t('notes.transformFailed'))
    } finally {
      setIsConverting(false)
    }
  }

  if (mode === 'fullPage') {
    const handleCloseWithSave = async () => {
      // A save is already running: close now, the editor saves anything newer when it unmounts.
      if (state.isSaving) {
        onClose()
        return
      }
      if (state.isDirty) {
        const saved = await actions.handleSaveInPlace()
        if (!saved) return
      }
      onClose()
    }

    const noteTitle = state.title.trim() || t('notes.untitled')
    const saveLabel = readOnly
      ? t('notes.readOnly')
      : state.isSaving
        ? t('notes.saving')
        : state.isDirty
          ? t('notes.dirtyStatus')
          : t('notes.savedStatus')
    // Breadcrumb: root notebook dot, its sub-notebooks (each opens its list), the note's notebook
    // (a switcher with its notes), then the note.
    const trail = notebookTrail(notebooks, note.notebookId)
    const ancestors = trail.slice(0, -1)
    const crumbHue = notebookHueFor(notebooks, note.notebookId)
    const ownsNote = !note._isShared
    const crumbName =
      trail[trail.length - 1]?.name || t(ownsNote ? 'sidebar.inbox' : 'sidebar.sharedWithMe')
    // A shared note's notebook belongs to someone else: the switcher would list the wrong notes.
    const canSwitch = !readOnly && ownsNote && (!note.notebookId || trail.length > 0)

    return (
      <header
        className={cn(
          'sticky top-0 z-30 flex h-[52px] w-full shrink-0 items-center gap-2 bg-background/90 px-2 backdrop-blur-sm transition-[border-color] duration-150 supports-[backdrop-filter]:bg-background/80 sm:px-4',
          'border-b',
          scrolled ? 'border-border' : 'border-transparent',
        )}
      >
        {/* Left: back + breadcrumb */}
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <button
            type="button"
            onClick={handleCloseWithSave}
            title={backLabel}
            aria-label={backLabel}
            className={HEADER_ICON_BTN}
          >
            <ArrowLeft className="size-4 rtl:rotate-180" />
          </button>
          <nav
            aria-label={t('noteInspector.breadcrumb')}
            className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground"
          >
            <span
              aria-hidden
              className="ms-1 hidden size-[7px] shrink-0 rounded-[2px] sm:block"
              style={{ background: crumbHue.solid }}
            />
            {ancestors.map((nb) => (
              <span key={nb.id} className="hidden min-w-0 items-center gap-1.5 lg:flex">
                <button
                  type="button"
                  onClick={() => void openNotebook(nb.id)}
                  title={t('editorNav.openNotebookNamed', { name: nb.name })}
                  className="-mx-1 max-w-[10rem] truncate rounded-md px-1 py-0.5 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  dir="auto"
                >
                  {nb.name}
                </button>
                <span aria-hidden className="text-faint-foreground">
                  /
                </span>
              </span>
            ))}
            {canSwitch ? (
              <NotebookSwitcherPopover
                noteId={note.id}
                notebookId={note.notebookId ?? null}
                name={crumbName}
                hue={crumbHue}
                canMove
                onOpenNote={(id, nbId) => void openNote(id, nbId)}
                onOpenNotebook={() => void openNotebook(note.notebookId ?? null)}
                onMove={(anchor) => openMovePicker(anchor, 'start')}
              />
            ) : (
              <button
                type="button"
                onClick={handleCloseWithSave}
                className="-mx-1 hidden max-w-[14rem] shrink truncate rounded-md px-1 py-0.5 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:block"
                dir="auto"
              >
                {crumbName}
              </button>
            )}
            <span aria-hidden className="hidden text-faint-foreground sm:inline">
              /
            </span>
            <span className="min-w-0 truncate text-foreground" dir="auto" aria-current="page">
              {noteTitle}
            </span>
          </nav>
          <NotePrevNext />
        </div>

        {/* Right: status + actions */}
        <div className="flex shrink-0 items-center gap-0.5">
          <span
            role="status"
            className="me-2 hidden items-center gap-1.5 text-xs text-muted-foreground select-none sm:flex"
            title={
              readOnly && note._isShared
                ? t('notes.sharedReadOnly')
                : note.historyEnabled
                  ? `${saveLabel} · ${t('notes.historyEnabledTooltip')}`
                  : saveLabel
            }
          >
            {readOnly ? (
              <Eye className="size-3" aria-hidden />
            ) : state.isSaving ? (
              <Loader2 className="size-3 animate-spin" aria-hidden />
            ) : (
              <span
                className={cn('size-1.5 rounded-full', state.isDirty ? 'bg-warning' : 'bg-success')}
                aria-hidden
              />
            )}
            <span>{saveLabel}</span>
          </span>
          <span role="status" className="sr-only sm:hidden">
            {saveLabel}
          </span>

          {/* Save — only when autosave is off (Cmd+S still works) */}
          {!readOnly && !state.autoSaveEnabled && (
            <button
              type="button"
              title={state.isDirty ? t('notes.saveNow') : t('notes.noModification')}
              aria-label={state.isDirty ? t('notes.saveNoteAria') : t('notes.noChangesToSaveAria')}
              onClick={() => actions.handleSaveInPlace()}
              disabled={state.isSaving || !state.isDirty}
              className={cn(HEADER_ICON_BTN, state.isDirty && 'text-foreground')}
            >
              {state.isSaving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
            </button>
          )}

          {/* 3. Publish */}
          {!readOnly && ownsNote && (
            <button
              type="button"
              title={
                publishMeta.isPublic
                  ? `${t('richTextEditor.publishTitle')} · ${t('richTextEditor.publishLive')}`
                  : t('richTextEditor.publishTitle')
              }
              aria-label={t('richTextEditor.publishTitle')}
              aria-haspopup="dialog"
              onClick={() => setPublishOpen(true)}
              className={cn(
                HEADER_ICON_BTN,
                'relative',
                publishMeta.isPublic && 'text-success hover:text-success',
              )}
            >
              <Globe className="size-4" />
              {publishMeta.isPublic && (
                <span
                  className="absolute end-1.5 top-1.5 size-1.5 rounded-full bg-success"
                  aria-hidden
                />
              )}
            </button>
          )}

          {/* 4. Share */}
          {!readOnly && ownsNote && (
            <button
              title={t('notes.shareNoteTitle')}
              aria-label={t('notes.shareNoteAria')}
              type="button"
              onClick={() => setShareOpen(true)}
              className={cn(HEADER_ICON_BTN, 'hidden sm:inline-flex')}
            >
              <Share2 className="size-4" />
            </button>
          )}

          {/* 5. AI assistant */}
          <button
            title={t('ai.openAssistant')}
            aria-label={t('ai.openAssistant')}
            type="button"
            aria-pressed={state.aiOpen}
            onClick={() => actions.setAiOpen(!state.aiOpen)}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-ai transition-colors duration-150 hover:bg-ai-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
              state.aiOpen && 'bg-ai-soft',
            )}
          >
            {/* AI is always named, never signalled by colour or icon alone (WCAG 1.4.1). */}
            <Sparkles className="size-4" aria-hidden />
            <span>{t('ai.shortLabel')}</span>
          </button>

          {/* 6–7. Brainstorm and study tools: in the overflow menu */}

          {/* 8. Voice / attachments / markdown tools */}
          {!readOnly && voiceSupported && voiceState === 'listening' && (
            <button
              title={voiceState === 'listening' ? t('editor.voiceStop') : t('editor.voiceStart')}
              aria-label={
                voiceState === 'listening'
                  ? t('richTextEditor.stopVoice')
                  : t('richTextEditor.startVoice')
              }
              onClick={toggleVoice}
              type="button"
              className={cn(
                HEADER_ICON_BTN,
                'hidden md:inline-flex',
                voiceState === 'listening' &&
                  'bg-destructive/10 text-destructive hover:text-destructive motion-safe:animate-pulse',
              )}
            >
              {voiceState === 'listening' ? (
                <MicOff className="size-4" />
              ) : (
                <Mic className="size-4" />
              )}
            </button>
          )}

          {!readOnly && onToggleAttachments && (attachmentsCount ?? 0) > 0 && (
            <button
              title={t('notes.attachments')}
              aria-label={t('notes.attachments')}
              type="button"
              onClick={onToggleAttachments}
              className={cn(HEADER_ICON_BTN, 'hidden w-auto gap-1 px-2 md:inline-flex')}
            >
              <Paperclip className="size-4" />
              <span className="font-mono text-xs tabular-nums">{attachmentsCount}</span>
            </button>
          )}

          {state.isMarkdown && !readOnly && (
            <button
              title={
                state.showMarkdownPreview
                  ? t('notes.markdownEditingTitle')
                  : t('notes.markdownPreviewTitle')
              }
              aria-label={
                state.showMarkdownPreview
                  ? t('notes.markdownEditingTitle')
                  : t('notes.markdownPreviewTitle')
              }
              type="button"
              aria-pressed={state.showMarkdownPreview}
              onClick={() => actions.setShowMarkdownPreview(!state.showMarkdownPreview)}
              className={cn(
                HEADER_ICON_BTN,
                'hidden md:inline-flex',
                state.showMarkdownPreview && 'bg-accent text-foreground',
              )}
            >
              <Eye className="size-4" />
            </button>
          )}

          {state.isMarkdown && !readOnly && (
            <button
              title={t('ai.convertToRichtext')}
              aria-label={t('ai.convertToRichtext')}
              onClick={handleConvertToRichtext}
              disabled={isConverting}
              type="button"
              className={cn(HEADER_ICON_BTN, 'hidden md:inline-flex')}
            >
              {isConverting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Wand2 className="size-4" />
              )}
            </button>
          )}

          {/* 9. Overflow menu — always on mobile (secondary actions), desktop when editable */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                ref={moreButtonRef}
                type="button"
                aria-label={t('notes.optionsMenuAria')}
                title={t('notes.optionsMenuAria')}
                className={cn(HEADER_ICON_BTN, readOnly && 'md:hidden')}
              >
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {!readOnly && ownsNote && (
                <>
                  <DropdownMenuItem onClick={() => void handleTogglePin()}>
                    {pinned ? (
                      <PinOff className="h-4 w-4 me-2" />
                    ) : (
                      <Pin className="h-4 w-4 me-2" />
                    )}
                    {pinned ? t('editorNav.unpin') : t('editorNav.pin')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openMovePicker(moreButtonRef.current, 'end')}>
                    <FolderInput className="h-4 w-4 me-2" />
                    {t('editorNav.moveNoteMenu')}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              {!readOnly && ownsNote && (
                <DropdownMenuItem className="sm:hidden" onClick={() => setShareOpen(true)}>
                  <Share2 className="h-4 w-4 me-2" />
                  {t('notes.shareNoteTitle')}
                </DropdownMenuItem>
              )}

              {showLabs && !readOnly && (
                <DropdownMenuItem
                  onClick={() => {
                    const title = note.title || ''
                    const summary = state.content?.replace(/<[^>]*>/g, '').slice(0, 200) || ''
                    const seed = title ? `${title}. ${summary}` : summary
                    if (!seed.trim()) return
                    window.open(
                      `/brainstorm?seed=${encodeURIComponent(seed.slice(0, 300))}&sourceNoteId=${note.id}`,
                      '_self',
                    )
                  }}
                >
                  <Wind className="h-4 w-4 me-2" />
                  {t('notes.brainstormThisIdea')}
                </DropdownMenuItem>
              )}
              {!readOnly && onAddCover && (
                <DropdownMenuItem onClick={onAddCover}>
                  <ImageIcon className="h-4 w-4 me-2" />
                  {t('noteInspector.addCover')}
                </DropdownMenuItem>
              )}
              {!readOnly && (
                <>
                  {voiceSupported && (
                    <DropdownMenuItem onClick={toggleVoice}>
                      {voiceState === 'listening' ? (
                        <MicOff className="h-4 w-4 me-2" />
                      ) : (
                        <Mic className="h-4 w-4 me-2" />
                      )}
                      {voiceState === 'listening' ? t('editor.voiceStop') : t('editor.voiceStart')}
                    </DropdownMenuItem>
                  )}
                  {onToggleAttachments && (
                    <DropdownMenuItem onClick={onToggleAttachments}>
                      <Paperclip className="h-4 w-4 me-2" />
                      {t('notes.attachments')}
                    </DropdownMenuItem>
                  )}
                  {state.isMarkdown && (
                    <>
                      <DropdownMenuItem
                        className="md:hidden"
                        onClick={() => actions.setShowMarkdownPreview(!state.showMarkdownPreview)}
                      >
                        <Eye className="h-4 w-4 me-2" />
                        {state.showMarkdownPreview
                          ? t('notes.markdownEditingTitle')
                          : t('notes.markdownPreviewTitle')}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="md:hidden"
                        onClick={() => void handleConvertToRichtext()}
                      >
                        <Wand2 className="h-4 w-4 me-2" />
                        {t('ai.convertToRichtext')}
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator className="md:hidden" />
                  <DropdownMenuItem
                    className="hidden md:flex"
                    onClick={() => setEditorWidth(editorWidth === 'wide' ? 'normal' : 'wide')}
                  >
                    {editorWidth === 'wide' ? (
                      <Minimize2 className="h-4 w-4 me-2" />
                    ) : (
                      <Maximize2 className="h-4 w-4 me-2" />
                    )}
                    {editorWidth === 'wide' ? t('notes.normalWidth') : t('notes.fullWidth')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      const url = `${window.location.origin}${notePermalink(note.id, state.title)}`
                      navigator.clipboard
                        .writeText(url)
                        .then(() => toast.success(t('notes.linkCopied')))
                        .catch(() => toast.error(t('general.error')))
                    }}
                  >
                    <LinkIcon className="h-4 w-4 me-2" />
                    {t('notes.copyNoteLink')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportMarkdown}>
                    <FileDown className="h-4 w-4 me-2" />
                    {t('richTextEditor.exportMarkdown')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportPdf}>
                    <Printer className="h-4 w-4 me-2" />
                    {t('richTextEditor.exportPdf')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={openMarkdownImport}>
                    <FileUp className="h-4 w-4 me-2" />
                    {t('richTextEditor.importMarkdown')}
                  </DropdownMenuItem>
                  {ownsNote && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => setConfirmDeleteOpen(true)}
                        className="text-destructive focus:text-destructive"
                      >
                        <Trash2 className="h-4 w-4 me-2" />
                        {t('notes.deleteNoteConfirmItem')}
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <MoveToNotebookPickerPortal
            open={moveOpen}
            onOpenChange={setMoveOpen}
            anchorRef={moveAnchorRef}
            notebooks={notebooks}
            currentNotebookId={note.notebookId ?? null}
            onSelect={(id) => void moveCurrentNote(id)}
            align={moveAlign}
          />

          <ConfirmDeleteNoteDialog
            open={confirmDeleteOpen}
            onOpenChange={setConfirmDeleteOpen}
            onConfirm={async () => {
              try {
                await deleteNote(note.id, { skipRevalidation: true })
                emitNoteChange({ type: 'deleted', noteId: note.id, notebookId: note.notebookId })
                showNoteTrashedToast(note, t)
                onClose()
              } catch {
                toast.error(t('notes.deleteNoteFailedToast'))
              }
            }}
          />

          {shareOpen && <NoteShareDialog noteId={note.id} onClose={() => setShareOpen(false)} />}

          <FlashcardGenerateDialog
            open={flashcardsOpen}
            onClose={() => setFlashcardsOpen(false)}
            noteId={note.id}
            noteTitle={state.title || note.title || 'Untitled'}
            onSaved={(deckId) => {
              toast.success(t('flashcards.savedCount', { count: '' }).replace('{count}', ''), {
                description: t('flashcards.reviewNow'),
                action: {
                  label: t('flashcards.reviewNow'),
                  onClick: () => {
                    window.open(`/revision?deckId=${encodeURIComponent(deckId)}`, '_self')
                  },
                },
                duration: 8000,
              })
            }}
          />

          {!readOnly && (
            <PublishDialog
              open={publishOpen}
              onOpenChange={setPublishOpen}
              noteId={note.id}
              ensureSaved={ensureNoteSaved}
              onPublishStateChange={handlePublishStateChange}
              onOpenInteractive={handlePublishInteractivePage}
              onArticleCreated={handleArticleCreated}
            />
          )}

          <InteractivePagePublishDialog
            open={interactivePageOpen}
            onOpenChange={setInteractivePageOpen}
            noteId={note.id}
            content={interactivePageContent}
            language={language}
            onPublished={(slug) => {
              setPublishMeta({
                isPublic: true,
                slug,
                template: 'interactive-page',
              })
              emitNoteChange({
                type: 'updated',
                note: {
                  ...note,
                  isPublic: true,
                  publicSlug: slug,
                  publishedTemplate: 'interactive-page',
                },
              })
            }}
          />

          <button
            type="button"
            aria-label={state.inspectorOpen ? t('noteInspector.close') : t('noteInspector.open')}
            title={state.inspectorOpen ? t('noteInspector.close') : t('noteInspector.open')}
            aria-pressed={state.inspectorOpen}
            onClick={() => actions.setInspectorOpen(!state.inspectorOpen)}
            className={cn(
              HEADER_ICON_BTN,
              'relative',
              state.inspectorOpen && 'bg-accent text-foreground',
            )}
          >
            <PanelRight className="size-4 rtl:-scale-x-100" />
            {!state.inspectorOpen && echoCount > 0 && (
              <span
                className="absolute -end-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ai px-1 font-mono text-xs leading-none text-ai-foreground"
                aria-label={t('noteInspector.echoLine', { count: echoCount })}
              >
                {echoCount}
              </span>
            )}
          </button>
        </div>
      </header>
    )
  }

  return (
    <>
      <div className="flex items-center justify-between pt-3 border-t border-border/30">
        <div className="flex items-center gap-0.5">
          {!readOnly && (
            <>
              <Button
                variant="ghost"
                size="icon"
                className={cn('h-8 w-8 rounded-md', state.currentReminder && 'text-primary')}
                onClick={() => actions.setShowReminderDialog(true)}
                title={t('notes.setReminder')}
              >
                <Bell className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-md"
                onClick={() => fileInputRef.current?.click()}
                title={t('notes.addImage')}
              >
                <ImageIcon className="h-4 w-4" />
              </Button>

              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-md"
                onClick={() => actions.setShowLinkDialog(true)}
                title={t('notes.addLink')}
              >
                <LinkIcon className="h-4 w-4" />
              </Button>

              {state.isMarkdown && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-md"
                  onClick={() => actions.setShowMarkdownPreview(!state.showMarkdownPreview)}
                  title={state.showMarkdownPreview ? t('general.edit') : t('notes.preview')}
                >
                  <Eye className="h-4 w-4" />
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                className={cn(
                  'h-8 gap-1.5 px-2 text-xs font-medium transition-all duration-200 rounded-md',
                  state.aiOpen && 'bg-primary/10 text-primary',
                )}
                onClick={() => actions.setAiOpen(!state.aiOpen)}
                title={t('ai.aiNoteTitle')}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('ai.aiNoteTitle')}</span>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-md"
                    title={t('notes.changeSize')}
                  >
                    <Maximize2 className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <div className="flex flex-col gap-1 p-1">
                    {(['small', 'medium', 'large'] as const).map((s) => (
                      <Button
                        key={s}
                        variant="ghost"
                        size="sm"
                        onClick={() => actions.setSize(s)}
                        className={cn('justify-start capitalize', state.size === s && 'bg-accent')}
                      >
                        {s}
                      </Button>
                    ))}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-md"
                    title={t('notes.changeColor')}
                  >
                    <Palette className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <div className="grid grid-cols-5 gap-2 p-2">
                    {Object.entries(NOTE_COLORS).map(([colorName, classes]) => (
                      <button
                        key={colorName}
                        className={cn(
                          'h-7 w-7 rounded-full border-2 transition-transform hover:scale-110',
                          classes.bg,
                          state.color === colorName ? 'border-border' : 'border-border',
                        )}
                        onClick={() => actions.setColor(colorName as NoteColor)}
                        title={colorName}
                      />
                    ))}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>

              <LabelManager
                existingLabels={state.labels}
                notebookId={note.notebookId}
                onUpdate={actions.setLabels}
              />
            </>
          )}
          {readOnly && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="text-xs">{t('notes.sharedReadOnly')}</span>
            </div>
          )}
        </div>

        <div className="flex gap-2">
          {readOnly ? (
            <>
              <Button
                variant="default"
                onClick={actions.handleMakeCopy}
                className="flex items-center gap-2"
              >
                <Copy className="h-4 w-4" />
                {t('notes.makeCopy')}
              </Button>
              <Button
                variant="ghost"
                className="flex items-center gap-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={async () => {
                  try {
                    await leaveSharedNote(note.id, { skipRevalidation: true })
                    emitNoteChange({
                      type: 'deleted',
                      noteId: note.id,
                      notebookId: note.notebookId,
                    })
                    toast.success(t('notes.leftShare'))
                    onClose()
                  } catch {
                    toast.error(t('general.error'))
                  }
                }}
              >
                <LogOut className="h-4 w-4" />
                {t('notes.leaveShare')}
              </Button>
              <Button variant="ghost" onClick={onClose}>
                {t('general.close')}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={onClose}>
                {t('general.cancel')}
              </Button>
              <Button onClick={() => actions.handleSave()} disabled={state.isSaving}>
                {state.isSaving ? t('notes.saving') : t('general.save')}
              </Button>
            </>
          )}
        </div>
      </div>
    </>
  )
}
