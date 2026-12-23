'use client'

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  ReactNode,
  useLayoutEffect,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Note, CheckItem, NOTE_COLORS, NoteColor, LinkMetadata, NoteSize } from '@/lib/types'
import { notifyNewVersion } from '@/lib/new-version-toast'
import {
  writeLocalDraft,
  readLocalDraft,
  clearLocalDraft,
  toIsoOrNull,
} from '@/lib/notes/local-draft'
import {
  updateNote,
  saveNoteFromEditor,
  discardEmptyNote,
  createNote,
  cleanupOrphanedImages,
} from '@/app/actions/notes'
import { fetchLinkMetadata } from '@/app/actions/scrape'
import { useNotebooks } from '@/context/notebooks-context'
import { emitNoteChange, NOTE_REQUEST_SAVE_EVENT } from '@/lib/note-change-sync'
import { useAutoTagging } from '@/hooks/use-auto-tagging'
import { useTitleSuggestions } from '@/hooks/use-title-suggestions'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { usePlural } from '@/lib/i18n/use-plural'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { useSession } from 'next-auth/react'
import { getAISettings, updateAISettings } from '@/app/actions/ai-settings'
import { uploadImage, UploadRefusedError } from '@/lib/client/upload-image'
import { extractImagesFromHTML } from '@/lib/utils'
import { queryKeys } from '@/lib/query-keys'
import { freshNoteTitle } from '@/lib/navigation/fresh-notes'
import { isReadOnlyShare } from '@/lib/notes/share-access'
import type { RichTextEditorHandle } from '@/components/rich-text-editor'
import type { TitleSuggestion } from '@/hooks/use-title-suggestions'
import type {
  NoteEditorState,
  NoteEditorActions,
  NoteEditorContextValue,
  NoteInspectorTab,
} from './types'

const AUTOSAVE_DELAY_MS = 2000
const INSPECTOR_STORAGE_KEY = 'memento:note-inspector'

const NoteEditorContext = createContext<NoteEditorContextValue | undefined>(undefined)

interface NoteEditorProviderProps {
  note: Note
  readOnly?: boolean
  fullPage?: boolean
  onNoteSaved?: (savedNote: Note) => void
  onDiscardedIfEmpty?: (noteId: string) => void
  children: ReactNode
}

export function NoteEditorProvider({
  note,
  readOnly: readOnlyRequested = false,
  fullPage = false,
  onNoteSaved,
  onDiscardedIfEmpty,
  children,
}: NoteEditorProviderProps) {
  const readOnly = readOnlyRequested || isReadOnlyShare(note)
  const { data: session } = useSession()
  const { t } = useLanguage()
  const tp = usePlural()
  const { requestAiConsent, requestSuggestions } = useAiConsent()
  const queryClient = useQueryClient()
  const {
    labels: globalLabels,
    addLabel,
    refreshLabels,
    setNotebookId: setContextNotebookId,
    notebooks,
  } = useNotebooks()

  const [autoLabelingEnabled, setAutoLabelingEnabled] = useState(true)
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(true)

  useEffect(() => {
    if (session?.user?.id) {
      getAISettings(session.user.id)
        .then((settings) => {
          setAutoLabelingEnabled(settings.autoLabeling !== false)
          setAutoSaveEnabled(settings.autoSave !== false)
        })
        .catch((err) => console.error('Failed to fetch AI settings', err))
    }
  }, [session?.user?.id])

  const [title, setTitle] = useState(note.title || '')
  const contentRef = useRef(note.content)
  /** Content as last persisted: closing the editor compares the live document with it. */
  const lastSavedContentRef = useRef(note.content)
  /** Version the next save expects on the server (conflict check); null skips the check. */
  const expectedContentUpdatedAtRef = useRef<string | null>(toIsoOrNull(note.contentUpdatedAt))
  const saveConflictRef = useRef(false)
  const saveFailuresRef = useRef(0)
  const [content, setContentState] = useState(note.content)
  const debounceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setContentImmediate = useCallback((newVal: string) => {
    contentRef.current = newVal
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current)
    }
    setContentState(newVal)
  }, [])

  // setContent updates contentRef at once (for saves) but re-renders only after an 800 ms
  // throttle, to avoid one render per keystroke.
  const setContent = useCallback((newVal: string) => {
    contentRef.current = newVal
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current)
    }
    debounceTimeoutRef.current = setTimeout(() => {
      setContentState(newVal)
    }, 800)
  }, [])
  const [checkItems, setCheckItems] = useState<CheckItem[]>(note.checkItems || [])
  const [labels, setLabels] = useState<string[]>(note.labels || [])
  const [images, setImages] = useState<string[]>(note.images || [])
  const [links, setLinks] = useState<LinkMetadata[]>(note.links || [])
  const [color, setColor] = useState(note.color)
  const [size, setSize] = useState<NoteSize>(note.size || 'small')
  const [isSaving, setIsSaving] = useState(false)
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null)
  const [removedImageUrls, setRemovedImageUrls] = useState<string[]>([])
  const [isMarkdown, setIsMarkdown] = useState(note.type === 'markdown')
  const [showMarkdownPreview, setShowMarkdownPreview] = useState(note.type === 'markdown')

  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const richTextEditorRef = useRef<RichTextEditorHandle>(null)
  const prevNoteRef = useRef(note)

  useEffect(() => {
    const prev = prevNoteRef.current

    if (note.id !== prev.id) {
      lastSavedContentRef.current = note.content
      expectedContentUpdatedAtRef.current = toIsoOrNull(note.contentUpdatedAt)
      saveConflictRef.current = false
      saveFailuresRef.current = 0
      setTitle(note.title || '')
      setContentImmediate(note.content)
      setCheckItems(note.checkItems || [])
      setLabels(note.labels || [])
      setImages(note.images || [])
      setLinks(note.links || [])
      setColor(note.color)
      setSize(note.size || 'small')
      setIsMarkdown(note.type === 'markdown')
      setShowMarkdownPreview(note.type === 'markdown')
      setCurrentReminder(note.reminder ? new Date(note.reminder as unknown as string) : null)
    } else {
      if (note.title !== prev.title) setTitle(note.title || '')
      // Keep the content when only images or links changed (after a save)
      if (note.content !== prev.content) setContentImmediate(note.content)
      if (JSON.stringify(note.checkItems || []) !== JSON.stringify(prev.checkItems || [])) {
        setCheckItems(note.checkItems || [])
      }
      if (JSON.stringify(note.labels || []) !== JSON.stringify(prev.labels || [])) {
        setLabels(note.labels || [])
      }
      if (JSON.stringify(note.images || []) !== JSON.stringify(prev.images || [])) {
        setImages(note.images || [])
      }
      if (JSON.stringify(note.links || []) !== JSON.stringify(prev.links || [])) {
        setLinks(note.links || [])
      }
      if (note.color !== prev.color) setColor(note.color)
      if ((note.size || 'small') !== (prev.size || 'small')) setSize(note.size || 'small')
      const noteIsMarkdown = note.type === 'markdown'
      const prevIsMarkdown = prev.type === 'markdown'
      if (noteIsMarkdown !== prevIsMarkdown) {
        setIsMarkdown(noteIsMarkdown)
        setShowMarkdownPreview(noteIsMarkdown)
      }
      const prevReminder = prev.reminder
        ? new Date(prev.reminder as unknown as string).getTime()
        : null
      const nextReminder = note.reminder
        ? new Date(note.reminder as unknown as string).getTime()
        : null
      if (prevReminder !== nextReminder) {
        setCurrentReminder(note.reminder ? new Date(note.reminder as unknown as string) : null)
      }
    }

    prevNoteRef.current = note
  }, [note])

  useEffect(() => {
    setContextNotebookId(note.notebookId || null)
  }, [note.notebookId, setContextNotebookId])

  const [dismissedTags, setDismissedTags] = useState<string[]>([])
  const dismissedTagsLoadedRef = useRef(false)

  useEffect(() => {
    dismissedTagsLoadedRef.current = false
    try {
      const stored = localStorage.getItem(`dismissed-tags-${note.id}`)
      if (stored) {
        setDismissedTags(JSON.parse(stored))
        dismissedTagsLoadedRef.current = true
      } else {
        setDismissedTags([])
      }
    } catch (_) {
      setDismissedTags([])
    }
  }, [note.id])

  // A shared note's labels belong to its owner.
  const autoTaggingEnabled =
    autoLabelingEnabled && dismissedTags.length < 3 && !readOnly && !note._isShared

  const { suggestions, isAnalyzing: isAnalyzingSuggestions } = useAutoTagging({
    content: content,
    notebookId: note.notebookId,
    enabled: autoTaggingEnabled,
  })

  const [showReminderDialog, setShowReminderDialog] = useState(false)
  const [currentReminder, setCurrentReminder] = useState<Date | null>(
    note.reminder ? new Date(note.reminder as unknown as string) : null,
  )

  const [showLinkDialog, setShowLinkDialog] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')

  const [titleSuggestions, setTitleSuggestions] = useState<TitleSuggestion[]>([])
  const [isGeneratingTitles, setIsGeneratingTitles] = useState(false)

  const [isReformulating, setIsReformulating] = useState(false)
  const [reformulationModal, setReformulationModal] = useState<{
    originalText: string
    reformulatedText: string
    option: string
  } | null>(null)

  const [isProcessingAI, setIsProcessingAI] = useState(false)
  const [dialogAiOpen, setDialogAiOpen] = useState(false)
  const [dialogInfoOpen, setDialogInfoOpen] = useState(false)
  // Full page: one "Second Brain" inspector with three tabs, its state remembered across notes.
  const [inspectorOpen, setInspectorOpenState] = useState(false)
  const [inspectorTab, setInspectorTabState] = useState<NoteInspectorTab>('connections')
  useEffect(() => {
    if (!fullPage) return
    try {
      const saved = JSON.parse(window.localStorage.getItem(INSPECTOR_STORAGE_KEY) || 'null') as {
        open?: boolean
        tab?: NoteInspectorTab
      } | null
      if (saved?.tab && ['connections', 'ai', 'details'].includes(saved.tab))
        setInspectorTabState(saved.tab)
      // On phones the inspector is a full-screen sheet: never reopen it by itself.
      if (saved?.open && window.matchMedia('(min-width: 768px)').matches)
        setInspectorOpenState(true)
    } catch {
      /* storage unavailable */
    }
  }, [fullPage])
  const persistInspector = useCallback((open: boolean, tab: NoteInspectorTab) => {
    try {
      window.localStorage.setItem(INSPECTOR_STORAGE_KEY, JSON.stringify({ open, tab }))
    } catch {
      /* storage unavailable */
    }
  }, [])
  const inspectorRef = useRef({ open: inspectorOpen, tab: inspectorTab })
  inspectorRef.current = { open: inspectorOpen, tab: inspectorTab }
  const setInspectorOpen = useCallback(
    (open: boolean) => {
      setInspectorOpenState(open)
      persistInspector(open, inspectorRef.current.tab)
    },
    [persistInspector],
  )
  const openInspector = useCallback(
    (tab: NoteInspectorTab) => {
      setInspectorTabState(tab)
      setInspectorOpenState(true)
      persistInspector(true, tab)
    },
    [persistInspector],
  )
  /** Closes the inspector only when it shows this tab ("close the AI panel" must not close Details). */
  const closeInspectorTab = useCallback(
    (tab: NoteInspectorTab) => {
      if (inspectorRef.current.open && inspectorRef.current.tab === tab) setInspectorOpen(false)
    },
    [setInspectorOpen],
  )
  const aiOpen = fullPage ? inspectorOpen && inspectorTab === 'ai' : dialogAiOpen
  const infoOpen = fullPage ? inspectorOpen && inspectorTab === 'details' : dialogInfoOpen
  const setAiOpen = useCallback(
    (open: boolean) => {
      if (!fullPage) {
        setDialogAiOpen(open)
        return
      }
      if (open) openInspector('ai')
      else closeInspectorTab('ai')
    },
    [fullPage, openInspector, closeInspectorTab],
  )
  const setInfoOpen = useCallback(
    (open: boolean) => {
      if (!fullPage) {
        setDialogInfoOpen(open)
        return
      }
      if (open) openInspector('details')
      else closeInspectorTab('details')
    },
    [fullPage, openInspector, closeInspectorTab],
  )
  const [isDirty, setIsDirtyState] = useState(false)
  // Counts edits so a save only clears "modified" when nothing was typed while it ran.
  const editRevisionRef = useRef(0)
  const setIsDirty = useCallback((dirty: boolean) => {
    if (dirty) editRevisionRef.current += 1
    setIsDirtyState(dirty)
  }, [])

  const [dismissedTitleSuggestions, setDismissedTitleSuggestions] = useState(false)
  // Automatic title ideas: ask once per note, not after every pause in typing.
  const [autoTitleFetched, setAutoTitleFetched] = useState(false)
  const { suggestions: autoTitleSuggestions } = useTitleSuggestions({
    content,
    enabled: fullPage && !title && !dismissedTitleSuggestions && !autoTitleFetched,
  })

  useEffect(() => {
    if (autoTitleSuggestions.length > 0) {
      setTitleSuggestions(autoTitleSuggestions)
      setAutoTitleFetched(true)
    }
  }, [autoTitleSuggestions])

  const [previousContentForCopilot, setPreviousContentForCopilot] = useState<string | null>(null)

  const [comparisonNotes, setComparisonNotes] = useState<Array<Partial<Note>>>([])
  const [fusionNotes, setFusionNotes] = useState<Array<Partial<Note>>>([])

  const existingLabelsLower = useMemo(
    () => (note.labels || []).map((l) => l.toLowerCase()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(note.labels)],
  )
  const filteredSuggestions = useMemo(
    () =>
      suggestions.filter((s) => {
        if (!s || !s.tag) return false
        return !dismissedTags.includes(s.tag) && !existingLabelsLower.includes(s.tag.toLowerCase())
      }),
    [suggestions, dismissedTags, existingLabelsLower],
  )

  const colorClasses = NOTE_COLORS[color as NoteColor] || NOTE_COLORS.default

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files) return

    for (const file of Array.from(files)) {
      try {
        const url = await uploadImage(file)
        setImages((prev) => (prev.includes(url) ? prev : [...prev, url]))
        setIsDirty(true)
      } catch (error) {
        console.error('Upload error:', error)
        toast.error(
          error instanceof UploadRefusedError
            ? error.message
            : t('notes.uploadFailed', { filename: file.name }),
        )
      }
    }
  }

  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      if (!isMarkdown && (e.target as HTMLElement)?.closest('.notion-editor')) return
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          e.preventDefault()
          const file = item.getAsFile()
          if (!file) continue
          try {
            const url = await uploadImage(file)
            setImages((prev) => (prev.includes(url) ? prev : [...prev, url]))
            setIsDirty(true)
          } catch (error) {
            toast.error(
              error instanceof UploadRefusedError
                ? error.message
                : t('notes.uploadFailed', { filename: 'pasted image' }),
            )
          }
        }
      }
    }
    document.addEventListener('paste', handlePaste, { capture: true })
    return () => document.removeEventListener('paste', handlePaste, { capture: true } as any)
  }, [t, isMarkdown])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.max(el.scrollHeight, 280) + 'px'
  }, [content])

  useEffect(() => {
    if (showMarkdownPreview) return
    const raf = requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.style.height = 'auto'
      el.style.height = Math.max(el.scrollHeight, 280) + 'px'
      el.focus()
    })
    return () => cancelAnimationFrame(raf)
  }, [showMarkdownPreview])

  const handleRemoveImage = (index: number) => {
    const removedUrl = images[index]
    setImages(images.filter((_, i) => i !== index))
    if (removedUrl) {
      setRemovedImageUrls((prev) => [...prev, removedUrl])
    }
    setIsDirty(true)
  }

  const handleAddLink = async () => {
    if (!linkUrl) return

    setShowLinkDialog(false)

    try {
      const metadata = await fetchLinkMetadata(linkUrl)
      if (metadata) {
        setLinks((prev) => [...prev, metadata])
        setIsDirty(true)
        toast.success(t('notes.linkAdded'))
      } else {
        toast.warning(t('notes.linkMetadataFailed'))
        setLinks((prev) => [...prev, { url: linkUrl, title: linkUrl }])
        setIsDirty(true)
      }
    } catch (error) {
      console.error('Failed to add link:', error)
      toast.error(t('notes.linkAddFailed'))
    } finally {
      setLinkUrl('')
    }
  }

  const handleRemoveLink = (index: number) => {
    setLinks(links.filter((_, i) => i !== index))
    setIsDirty(true)
  }

  /** Images extracted from the body (TipTap / markdown); never an automatic cover */
  const contentImages = useMemo(() => {
    if (isMarkdown) {
      const urls = new Set<string>()
      for (const match of content.matchAll(/!\[.*?\]\((.*?)\)/g)) {
        const src = match[1]?.trim()
        if (src) urls.add(src)
      }
      return Array.from(urls)
    }
    return extractImagesFromHTML(content)
  }, [content, isMarkdown])

  /** allImages = explicit gallery + images of the body (for AI and the cover picker). */
  const allImages = useMemo(() => {
    return Array.from(new Set([...images, ...contentImages]))
  }, [images, contentImages])

  /** Explicit cover = first entry of note.images (never taken from the body) */
  const coverImage = images[0] ?? null

  const resolveContentForSave = useCallback((): string => {
    if (!isMarkdown) {
      const editor = richTextEditorRef.current?.getEditor()
      if (editor && !editor.isDestroyed) return editor.getHTML()
    }
    return contentRef.current
  }, [isMarkdown])

  /**
   * Images of the body are not merged in: a pasted image would also show under the title,
   * and removing it from the body would leave it there.
   */
  const resolveImagesForSave = useCallback(
    (_contentToSave: string): string[] => {
      return images.filter((url) => !removedImageUrls.includes(url))
    },
    [images, removedImageUrls],
  )

  const setCoverImage = useCallback((url: string) => {
    setImages((prev) => {
      const rest = prev.filter((u) => u !== url)
      return [url, ...rest]
    })
    setRemovedImageUrls((prev) => prev.filter((u) => u !== url))
    setIsDirty(true)
  }, [])

  const clearCoverImage = useCallback(() => {
    setImages((prev) => {
      if (prev.length === 0) return prev
      setRemovedImageUrls((r) => Array.from(new Set([...r, ...prev])))
      return []
    })
    setIsDirty(true)
  }, [])

  const handleGenerateTitles = async () => {
    // Use the live TipTap content rather than the debounced state
    const liveContent = resolveContentForSave()
    const fullContentForAI = [
      liveContent,
      ...links.map((l) => `${l.title || ''} ${l.description || ''}`),
    ]
      .join(' ')
      .trim()

    const wordCount = fullContentForAI.split(/\s+/).filter((word) => word.length > 0).length

    if (wordCount < 10) {
      toast.error(t('ai.titleGenerationMinWords', { count: wordCount }))
      return
    }

    const consented = await requestSuggestions()
    if (!consented) return

    setIsGeneratingTitles(true)
    try {
      const response = await fetch('/api/ai/title-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: fullContentForAI.substring(0, 8000) }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(
          errorData.errorKey
            ? t(errorData.errorKey)
            : errorData.error || t('ai.titleGenerationError'),
        )
      }

      const data = await response.json()
      setTitleSuggestions(data.suggestions || [])
      if (!fullPage && data.suggestions?.[0]?.title) {
        setTitle(data.suggestions[0].title)
        setIsDirty(true)
        setDismissedTitleSuggestions(true)
        toast.success(tp('ai.titlesGenerated', data.suggestions.length))
      } else if (data.suggestions?.length) {
        toast.success(tp('ai.titlesGenerated', data.suggestions.length))
      }
    } catch (error: any) {
      console.error('Error generating titles:', error)
      toast.error(error.message || t('ai.titleGenerationFailed'))
    } finally {
      setIsGeneratingTitles(false)
    }
  }

  const handleSelectTitle = (title: string) => {
    setTitle(title)
    setIsDirty(true)
    setTitleSuggestions([])
    toast.success(t('ai.titleApplied'))
  }

  const handleReformulate = async (option: 'clarify' | 'shorten' | 'improve') => {
    const selectedText = window.getSelection()?.toString()

    if (!selectedText && (!content || content.trim().length === 0)) {
      toast.error(t('ai.reformulationNoText'))
      return
    }

    let textToReformulate: string
    if (
      selectedText &&
      selectedText
        .trim()
        .split(/\s+/)
        .filter((word) => word.length > 0).length >= 10
    ) {
      textToReformulate = selectedText
    } else {
      textToReformulate = content
      if (selectedText) {
        toast.info(t('ai.reformulationSelectionTooShort'))
      }
    }

    const wordCount = textToReformulate
      .trim()
      .split(/\s+/)
      .filter((word) => word.length > 0).length

    if (wordCount < 10) {
      toast.error(t('ai.reformulationMinWords', { count: wordCount }))
      return
    }

    if (wordCount > 500) {
      toast.error(t('ai.reformulationMaxWords'))
      return
    }

    const consented = await requestAiConsent()
    if (!consented) return

    setIsReformulating(true)
    try {
      const response = await fetch('/api/ai/reformulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToReformulate,
          option: option,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(
          errorData.errorKey
            ? t(errorData.errorKey)
            : errorData.error || t('ai.reformulationError'),
        )
      }

      const data = await response.json()

      setReformulationModal({
        originalText: data.originalText,
        reformulatedText: data.reformulatedText,
        option: data.option,
      })
    } catch (error: any) {
      console.error('Error reformulating:', error)
      toast.error(error.message || t('ai.reformulationFailed'))
    } finally {
      setIsReformulating(false)
    }
  }

  const handleClarifyDirect = async () => {
    const wordCount = content.split(/\s+/).filter((w) => w.length > 0).length
    if (!content || wordCount < 10) {
      toast.error(t('ai.reformulationMinWords', { count: wordCount }))
      return
    }

    const consented = await requestAiConsent()
    if (!consented) return

    setIsProcessingAI(true)
    try {
      const response = await fetch('/api/ai/reformulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: content, option: 'clarify' }),
      })
      const data = await response.json()
      if (!response.ok)
        throw new Error(data.errorKey ? t(data.errorKey) : data.error || t('notes.clarifyFailed'))
      setContentImmediate(data.reformulatedText || data.text)
      setIsDirty(true)
      toast.success(t('ai.reformulationApplied'))
    } catch (error) {
      console.error('Clarify error:', error)
      toast.error(t('notes.clarifyFailed'))
    } finally {
      setIsProcessingAI(false)
    }
  }

  const handleShortenDirect = async () => {
    const wordCount = content.split(/\s+/).filter((w) => w.length > 0).length
    if (!content || wordCount < 10) {
      toast.error(t('ai.reformulationMinWords', { count: wordCount }))
      return
    }

    const consented = await requestAiConsent()
    if (!consented) return

    setIsProcessingAI(true)
    try {
      const response = await fetch('/api/ai/reformulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: content, option: 'shorten' }),
      })
      const data = await response.json()
      if (!response.ok)
        throw new Error(data.errorKey ? t(data.errorKey) : data.error || t('notes.shortenFailed'))
      setContentImmediate(data.reformulatedText || data.text)
      setIsDirty(true)
      toast.success(t('ai.reformulationApplied'))
    } catch (error) {
      console.error('Shorten error:', error)
      toast.error(t('notes.shortenFailed'))
    } finally {
      setIsProcessingAI(false)
    }
  }

  const handleImproveDirect = async () => {
    const wordCount = content.split(/\s+/).filter((w) => w.length > 0).length
    if (!content || wordCount < 10) {
      toast.error(t('ai.reformulationMinWords', { count: wordCount }))
      return
    }

    const consented = await requestAiConsent()
    if (!consented) return

    setIsProcessingAI(true)
    try {
      const response = await fetch('/api/ai/reformulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: content, option: 'improve' }),
      })
      const data = await response.json()
      if (!response.ok)
        throw new Error(data.errorKey ? t(data.errorKey) : data.error || t('notes.improveFailed'))
      setContentImmediate(data.reformulatedText || data.text)
      setIsDirty(true)
      toast.success(t('ai.reformulationApplied'))
    } catch (error) {
      console.error('Improve error:', error)
      toast.error(t('notes.improveFailed'))
    } finally {
      setIsProcessingAI(false)
    }
  }

  const handleTransformMarkdown = async () => {
    const wordCount = content.split(/\s+/).filter((w) => w.length > 0).length
    if (!content || wordCount < 10) {
      toast.error(t('ai.reformulationMinWords', { count: wordCount }))
      return
    }

    if (wordCount > 500) {
      toast.error(t('ai.reformulationMaxWords'))
      return
    }

    const consented = await requestAiConsent()
    if (!consented) return

    setIsProcessingAI(true)
    try {
      const response = await fetch('/api/ai/transform-markdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: content }),
      })
      const data = await response.json()
      if (!response.ok)
        throw new Error(data.errorKey ? t(data.errorKey) : data.error || t('notes.transformFailed'))

      setContentImmediate(data.transformedText)
      setIsDirty(true)
      setIsMarkdown(true)
      setShowMarkdownPreview(false)

      toast.success(t('ai.transformSuccess'))
    } catch (error) {
      console.error('Transform to markdown error:', error)
      toast.error(t('ai.transformError'))
    } finally {
      setIsProcessingAI(false)
    }
  }

  const handleApplyRefactor = () => {
    if (!reformulationModal) return

    setContentImmediate(reformulationModal.reformulatedText)
    setIsDirty(true)
    setReformulationModal(null)
    toast.success(t('ai.reformulationApplied'))
  }

  const handleReminderSave = async (date: Date) => {
    if (date < new Date()) {
      toast.error(t('notes.reminderPastError'))
      return
    }
    setCurrentReminder(date)
    try {
      await updateNote(note.id, { reminder: date }, { skipRevalidation: true })
      toast.success(t('notes.reminderSet', { datetime: date.toLocaleString() }))
    } catch {
      toast.error(t('notebook.savingReminder'))
    }
  }

  const handleRemoveReminder = async () => {
    setCurrentReminder(null)
    try {
      await updateNote(note.id, { reminder: null }, { skipRevalidation: true })
      toast.success(t('notes.reminderRemoved'))
    } catch {
      toast.error(t('notebook.removingReminder'))
    }
  }

  // Single save path
  const performSave = useCallback(
    async ({
      silent = false,
      force = false,
    }: { silent?: boolean; force?: boolean } = {}): Promise<boolean> => {
      if (saveConflictRef.current && !force) return false
      setIsSaving(true)
      const revisionAtStart = editRevisionRef.current
      try {
        const contentToSave = resolveContentForSave()
        const imagesToSave = resolveImagesForSave(contentToSave)
        // Keep special note types: daily notes are looked up by type, checklists own their items.
        const savedType = isMarkdown
          ? ('markdown' as const)
          : note.type === 'daily' || note.type === 'checklist'
            ? note.type
            : ('richtext' as const)
        const saveResult = await saveNoteFromEditor(
          note.id,
          {
            title: title.trim() || null,
            content: contentToSave,
            ...(note.type === 'checklist' ? { checkItems } : {}),
            labels,
            images: imagesToSave,
            links,
            color,
            reminder: currentReminder,
            isMarkdown,
            type: savedType,
            size,
          },
          force ? null : expectedContentUpdatedAtRef.current,
          { skipRevalidation: true },
        )
        if (!saveResult.ok) {
          // Changed elsewhere since it was opened: stop saving and let the user choose.
          saveConflictRef.current = true
          writeLocalDraft(note.id, title, contentToSave)
          toast.warning(t('notes.conflictTitle'), {
            id: `note-conflict-${note.id}`,
            description: t('notes.conflictDescription'),
            duration: Infinity,
            action: {
              label: t('notes.keepMyVersion'),
              onClick: () => {
                saveConflictRef.current = false
                void handleSaveInPlaceRef.current({ force: true })
              },
            },
            cancel: {
              label: t('notes.loadOtherVersion'),
              onClick: () => {
                clearLocalDraft(note.id)
                window.location.reload()
              },
            },
          })
          return false
        }
        const result = saveResult.note
        saveFailuresRef.current = 0
        toast.dismiss(`note-save-error-${note.id}`)
        clearLocalDraft(note.id)
        expectedContentUpdatedAtRef.current = toIsoOrNull(result.contentUpdatedAt)
        lastSavedContentRef.current = contentToSave
        const editedDuringSave = editRevisionRef.current !== revisionAtStart
        // Never push the saved snapshot back over text typed while the save was in flight.
        if (!editedDuringSave && contentToSave !== content) setContentImmediate(contentToSave)
        if (imagesToSave.length !== images.length || imagesToSave.some((u, i) => u !== images[i]))
          setImages(imagesToSave)
        prevNoteRef.current = { ...prevNoteRef.current, ...result }
        const deletedImages = Array.from(
          new Set([...removedImageUrls, ...images.filter((url) => !imagesToSave.includes(url))]),
        )
        if (deletedImages.length > 0) {
          cleanupOrphanedImages(deletedImages, note.id).catch(() => {})
          setRemovedImageUrls([])
        }
        await refreshLabels()
        onNoteSaved?.(result)
        queryClient.invalidateQueries({ queryKey: queryKeys.note(note.id) })
        queryClient.invalidateQueries({ queryKey: queryKeys.notes(note.notebookId) })
        emitNoteChange({ type: 'updated', note: result })
        if (editRevisionRef.current === revisionAtStart) setIsDirty(false)
        setLastSavedAt(new Date())
        if (!silent) toast.success(t('notes.saved'))
        return true
      } catch (error) {
        console.error('[SAVE] updateNote failed:', error)
        // Offline or server error: keep a local copy, show one lasting message, retry with backoff.
        saveFailuresRef.current += 1
        writeLocalDraft(note.id, title, resolveContentForSave())
        if (notifyNewVersion(error, t, t('toast.newVersionDraftKept'))) return false
        toast.error(t('notes.saveFailed'), {
          id: `note-save-error-${note.id}`,
          description: t('notes.saveRetrying'),
          duration: Infinity,
        })
        return false
      } finally {
        setIsSaving(false)
      }
    },
    [
      note.id,
      note.notebookId,
      note.type,
      title,
      labels,
      checkItems,
      images,
      links,
      color,
      currentReminder,
      isMarkdown,
      size,
      removedImageUrls,
      content,
      t,
    ],
  )

  const handleSave = useCallback(
    (opts?: { silent?: boolean; force?: boolean }) => performSave(opts),
    [performSave],
  )
  const handleSaveInPlace = useCallback(
    (opts?: { silent?: boolean; force?: boolean }) => performSave(opts),
    [performSave],
  )

  const handleCheckItem = (id: string) => {
    setCheckItems((items) =>
      items.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)),
    )
  }

  const handleUpdateCheckItem = (id: string, text: string) => {
    setCheckItems((items) => items.map((item) => (item.id === id ? { ...item, text } : item)))
  }

  const handleAddCheckItem = () => {
    setCheckItems([...checkItems, { id: Date.now().toString(), text: '', checked: false }])
  }

  const handleRemoveCheckItem = (id: string) => {
    setCheckItems((items) => items.filter((item) => item.id !== id))
  }

  const handleSelectGhostTag = async (tag: string) => {
    const tagExists = labels.some((l) => l.toLowerCase() === tag.toLowerCase())

    if (!tagExists) {
      setLabels((prev) => [...prev, tag])
      setIsDirty(true)

      const globalExists = globalLabels.some((l) => l.name.toLowerCase() === tag.toLowerCase())
      if (!globalExists) {
        try {
          await addLabel(tag)
        } catch (err) {
          console.error('Error creating auto-label:', err)
        }
      }
      toast.success(t('ai.tagAdded', { tag }))
    }
  }

  const handleDismissGhostTag = (tag: string) => {
    setDismissedTags((prev) => {
      const next = [...prev, tag]
      try {
        localStorage.setItem(`dismissed-tags-${note.id}`, JSON.stringify(next))
      } catch {
        // storage unavailable: the tag stays dismissed for this session only
      }
      return next
    })
  }

  const handleRemoveLabel = (label: string) => {
    setLabels(labels.filter((l) => l !== label))
    setIsDirty(true)
  }

  const handleMakeCopy = async () => {
    try {
      const newNote = await createNote({
        title: `${title || t('notes.untitled')} (${t('notes.copy')})`,
        content: content,
        color: color,
        checkItems: checkItems,
        labels: labels,
        images: images,
        links: links,
        isMarkdown,
        type: isMarkdown ? 'markdown' : 'richtext',
        size: size,
      })
      toast.success(t('notes.copySuccess'))
      queryClient.invalidateQueries({ queryKey: queryKeys.notes(note.notebookId) })
      emitNoteChange({ type: 'created', note: newNote })
    } catch (error) {
      console.error('Failed to copy note:', error)
      toast.error(t('notes.copyFailed'))
    }
  }

  const handleSaveInPlaceRef = useRef(handleSaveInPlace)
  handleSaveInPlaceRef.current = handleSaveInPlace
  const handleSaveRef = useRef(handleSave)
  handleSaveRef.current = handleSave

  const toggleAutoSave = useCallback(async () => {
    const nextVal = !autoSaveEnabled
    setAutoSaveEnabled(nextVal)
    if (session?.user?.id) {
      try {
        await updateAISettings({ autoSave: nextVal })
        toast.success(nextVal ? t('settings.autoSaveEnabled') : t('settings.autoSaveDisabled'))
      } catch (err) {
        console.error('Failed to update autoSave setting:', err)
        toast.error(t('general.error'))
      }
    }
  }, [autoSaveEnabled, session?.user?.id, t])

  // Auto-save 2 s after the note becomes modified, silently
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!autoSaveEnabled || !isDirty || isSaving || readOnly) return
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)
    // After failed saves, wait longer each time (2 s, 4 s … 32 s); coming back online retries at once.
    const delay = AUTOSAVE_DELAY_MS * 2 ** Math.min(saveFailuresRef.current, 4)
    const save = () => {
      if (fullPage) {
        void handleSaveInPlaceRef.current({ silent: true })
      } else {
        void handleSaveRef.current({ silent: true })
      }
    }
    autoSaveTimerRef.current = setTimeout(save, delay)
    const onOnline = () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)
      save()
    }
    window.addEventListener('online', onOnline)
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)
      window.removeEventListener('online', onOnline)
    }
  }, [isDirty, isSaving, readOnly, fullPage, autoSaveEnabled])

  // A local copy left by a failed save (closed tab, offline) newer than the saved note: offer it back.
  useEffect(() => {
    if (readOnly) return
    const draft = readLocalDraft(note.id)
    if (!draft) return
    const savedAt = new Date(note.contentUpdatedAt ?? note.updatedAt).getTime()
    if (draft.content === note.content || draft.savedAt <= savedAt) {
      clearLocalDraft(note.id)
      return
    }
    toast.info(t('notes.draftFound'), {
      id: `note-draft-${note.id}`,
      duration: Infinity,
      action: {
        label: t('notes.restoreDraft'),
        onClick: () => {
          setTitle(draft.title)
          setContentImmediate(draft.content)
          const editor = richTextEditorRef.current?.getEditor()
          if (editor && !editor.isDestroyed)
            editor.commands.setContent(draft.content, { emitUpdate: false })
          setIsDirty(true)
        },
      },
      cancel: { label: t('notes.discardDraft'), onClick: () => clearLocalDraft(note.id) },
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id])

  // Closing the editor (Back, Esc, click outside, switching note, navigation) must not drop the
  // last seconds of typing: the editor reports changes with a delay, so compare the live document
  // with what was saved rather than trusting "modified".
  const isDirtyRef = useRef(isDirty)
  isDirtyRef.current = isDirty
  const isMarkdownRef = useRef(isMarkdown)
  isMarkdownRef.current = isMarkdown
  const flushOnCloseRef = useRef<() => void>(() => {})
  flushOnCloseRef.current = () => {
    if (readOnly) return
    const live = contentRef.current
    const automaticTitle = freshNoteTitle(note.id)
    const isEmpty =
      (!title.trim() || title.trim() === automaticTitle) &&
      !live
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .trim() &&
      !/<(?:img|iframe|video|hr|table|pre)\b/i.test(live)
    if (onDiscardedIfEmpty && isEmpty && images.length === 0 && links.length === 0) {
      void discardEmptyNote(note.id, automaticTitle)
        .then((removed) => {
          if (removed) onDiscardedIfEmpty(note.id)
        })
        .catch(() => {})
      return
    }
    if (!autoSaveEnabled) return
    if (!isDirtyRef.current && live === lastSavedContentRef.current) return
    void handleSaveInPlaceRef.current({ silent: true })
  }
  // Leaving the note from the header (previous/next, breadcrumb, move) saves what is pending first,
  // typing the editor has not reported yet (it reports after a short delay) included.
  const lastUserInputAtRef = useRef(0)
  useEffect(() => {
    const onInput = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('.ProseMirror'))
        lastUserInputAtRef.current = Date.now()
    }
    const events = ['beforeinput', 'paste', 'cut', 'drop', 'compositionend'] as const
    events.forEach((name) => document.addEventListener(name, onInput, true))
    return () => events.forEach((name) => document.removeEventListener(name, onInput, true))
  }, [])
  const autoSaveEnabledRef = useRef(autoSaveEnabled)
  autoSaveEnabledRef.current = autoSaveEnabled
  const flushPendingEdits = useCallback(async (): Promise<boolean> => {
    if (readOnly) return true
    let pending = isDirtyRef.current
    if (!pending && !isMarkdownRef.current && Date.now() - lastUserInputAtRef.current < 3000) {
      // Not reported yet: typing from the last fraction of a second. Only when the user really
      // typed: the editor normalises markup on load, which must not rewrite an untouched note.
      const editor = richTextEditorRef.current?.getEditor()
      pending = Boolean(
        editor && !editor.isDestroyed && editor.getHTML() !== lastSavedContentRef.current,
      )
    }
    if (!pending) return true
    return handleSaveInPlaceRef.current({ silent: autoSaveEnabledRef.current })
  }, [readOnly])

  const mountedRef = useRef(false)
  useLayoutEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      // Snapshot now (the editor is about to be destroyed), decide after the commit: React's dev
      // StrictMode unmounts and remounts once on open, which must not count as closing the note.
      const editor = richTextEditorRef.current?.getEditor()
      if (!isMarkdownRef.current && editor && !editor.isDestroyed)
        contentRef.current = editor.getHTML()
      setTimeout(() => {
        if (!mountedRef.current) flushOnCloseRef.current()
      }, 0)
    }
  }, [])

  // Never lose typing when the tab is hidden or closed: save right away when it goes to the
  // background (tab switch, mobile app switch), and let the browser warn before unloading.
  useEffect(() => {
    if (!isDirty || readOnly) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      // If the user leaves anyway, the local copy is offered back next time.
      writeLocalDraft(note.id, title, resolveContentForSave())
      e.preventDefault()
      e.returnValue = ''
    }
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'hidden' || !autoSaveEnabled) return
      if (fullPage) {
        void handleSaveInPlaceRef.current({ silent: true })
      } else {
        void handleSaveRef.current({ silent: true })
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [isDirty, readOnly, fullPage, autoSaveEnabled, note.id, title, resolveContentForSave])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault()
        if (readOnly) return
        if (fullPage) {
          void handleSaveInPlaceRef.current()
        } else {
          void handleSaveRef.current()
        }
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [fullPage, readOnly])

  useEffect(() => {
    const onRequestSave = (event: Event) => {
      const detail = (event as CustomEvent<{ noteId?: string }>).detail
      if (detail?.noteId !== note.id || readOnly) return
      if (fullPage) {
        void handleSaveInPlaceRef.current()
      } else {
        void handleSaveRef.current()
      }
    }
    window.addEventListener(NOTE_REQUEST_SAVE_EVENT, onRequestSave)
    return () => window.removeEventListener(NOTE_REQUEST_SAVE_EVENT, onRequestSave)
  }, [note.id, fullPage, readOnly])

  const state: NoteEditorState = useMemo(
    () => ({
      title,
      content,
      checkItems,
      labels,
      images,
      links,
      color: color as NoteColor,
      size,
      showMarkdownPreview,
      removedImageUrls,
      isSaving,
      isDirty,
      lastSavedAt,
      isProcessingAI,
      aiOpen,
      infoOpen,
      inspectorOpen,
      inspectorTab,
      isGeneratingTitles,
      titleSuggestions,
      dismissedTitleSuggestions,
      isReformulating,
      reformulationModal,
      previousContentForCopilot,
      showReminderDialog,
      currentReminder,
      showLinkDialog,
      linkUrl,
      comparisonNotes,
      fusionNotes,
      dismissedTags,
      filteredSuggestions,
      isAnalyzingSuggestions,
      isMarkdown,
      allImages,
      contentImages,
      coverImage,
      colorClasses,
      autoSaveEnabled,
    }),
    [
      title,
      content,
      checkItems,
      labels,
      images,
      links,
      color,
      size,
      showMarkdownPreview,
      removedImageUrls,
      isSaving,
      isDirty,
      lastSavedAt,
      isProcessingAI,
      aiOpen,
      infoOpen,
      inspectorOpen,
      inspectorTab,
      isGeneratingTitles,
      titleSuggestions,
      dismissedTitleSuggestions,
      isReformulating,
      reformulationModal,
      previousContentForCopilot,
      showReminderDialog,
      currentReminder,
      showLinkDialog,
      linkUrl,
      comparisonNotes,
      fusionNotes,
      dismissedTags,
      filteredSuggestions,
      isAnalyzingSuggestions,
      isMarkdown,
      allImages,
      contentImages,
      coverImage,
      colorClasses,
      autoSaveEnabled,
    ],
  )

  const actions: NoteEditorActions = useMemo(
    () => ({
      setTitle: (t) => {
        setTitle(t)
        setIsDirty(true)
        setDismissedTitleSuggestions(true)
      },
      setDismissedTitleSuggestions,
      setContent: (c) => {
        setContent(c)
        setIsDirty(true)
      },
      setContentImmediate: (c) => {
        setContentImmediate(c)
        setIsDirty(true)
      },
      setCheckItems,
      handleCheckItem,
      handleUpdateCheckItem,
      handleAddCheckItem,
      handleRemoveCheckItem,
      setLabels: (l) => {
        setLabels(l)
        setIsDirty(true)
      },
      handleSelectGhostTag,
      handleDismissGhostTag,
      handleRemoveLabel,
      setImages,
      handleImageUpload,
      handleRemoveImage,
      setCoverImage,
      clearCoverImage,
      uploadImageFile: uploadImage,
      setLinks,
      handleAddLink,
      handleRemoveLink,
      setShowMarkdownPreview: (show) => {
        setShowMarkdownPreview(show)
        setIsDirty(true)
      },
      setIsMarkdown: (m) => {
        setIsMarkdown(m)
        setIsDirty(true)
      },
      convertToRichText: (html) => {
        setContentImmediate(html)
        setIsMarkdown(false)
        setShowMarkdownPreview(false)
        setIsDirty(true)
      },
      setColor: (c) => {
        setColor(c)
        setIsDirty(true)
      },
      setSize: (s) => {
        setSize(s)
        setIsDirty(true)
      },
      setShowReminderDialog,
      setCurrentReminder,
      handleReminderSave,
      handleRemoveReminder,
      setShowLinkDialog,
      setLinkUrl,
      handleGenerateTitles,
      handleSelectTitle,
      handleReformulate,
      handleApplyRefactor,
      handleClarifyDirect,
      handleShortenDirect,
      handleImproveDirect,
      handleTransformMarkdown,
      handleSave,
      handleSaveInPlace,
      flushPendingEdits,
      handleMakeCopy,
      setComparisonNotes,
      setFusionNotes,
      setReformulationModal,
      setIsDirty,
      setAiOpen,
      setInfoOpen,
      setInspectorOpen,
      openInspector,
      setIsGeneratingTitles,
      setIsAnalyzingSuggestions: (_a) => {
        /* handled by useAutoTagging */
      },
      setPreviousContentForCopilot,
      toggleAutoSave,
    }),
    [
      setContent,
      setContentImmediate,
      setCoverImage,
      clearCoverImage,
      handleCheckItem,
      handleUpdateCheckItem,
      handleAddCheckItem,
      handleRemoveCheckItem,
      handleSelectGhostTag,
      handleDismissGhostTag,
      handleRemoveLabel,
      handleImageUpload,
      handleRemoveImage,
      handleAddLink,
      handleRemoveLink,
      handleReminderSave,
      handleRemoveReminder,
      handleGenerateTitles,
      handleSelectTitle,
      handleReformulate,
      handleApplyRefactor,
      handleClarifyDirect,
      handleShortenDirect,
      handleImproveDirect,
      handleTransformMarkdown,
      handleSave,
      handleSaveInPlace,
      flushPendingEdits,
      handleMakeCopy,
      toggleAutoSave,
      setAiOpen,
      setInfoOpen,
      setInspectorOpen,
      openInspector,
    ],
  )

  // Mapped outside the useMemo to keep the same array between renders of the context
  const mappedNotebooks = useMemo(
    () =>
      notebooks.map((nb) => ({
        id: nb.id,
        name: nb.name,
        parentId: nb.parentId,
        color: nb.color,
        trashedAt: nb.trashedAt,
      })),
    [notebooks],
  )

  const value: NoteEditorContextValue = useMemo(
    () => ({
      note,
      readOnly,
      fullPage,
      state,
      actions,
      notebooks: mappedNotebooks,
      globalLabels,
      fileInputRef,
      textareaRef,
      richTextEditorRef,
    }),
    [note, readOnly, fullPage, state, actions, mappedNotebooks, globalLabels],
  )

  return <NoteEditorContext.Provider value={value}>{children}</NoteEditorContext.Provider>
}

export function useNoteEditorContext() {
  const context = useContext(NoteEditorContext)
  if (context === undefined) {
    throw new Error('useNoteEditorContext must be used within a NoteEditorProvider')
  }
  return context
}
