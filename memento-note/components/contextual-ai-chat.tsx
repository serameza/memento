'use client'

import { useRef, useEffect, useState } from 'react'
import { useChat } from '@ai-sdk/react'
import { markdownToNoteHtml } from '@/lib/ai/markdown-to-note-html'
import { SLIDE_THEMES, SLIDE_THEME_IDS, type SlideThemeId } from '@/lib/slides/themes'
import { summarizeFixes, type FixSummaryLine } from '@/lib/slides/fixes'
import { DefaultChatTransport } from 'ai'
import type { UIMessage } from 'ai'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  X,
  Bot,
  Sparkles,
  Send,
  Loader2,
  Square,
  Briefcase,
  Palette,
  GraduationCap,
  Coffee,
  Lightbulb,
  Minimize2,
  AlignLeft,
  Wand2,
  Globe,
  BookOpen,
  RotateCcw,
  Check,
  Workflow,
  Maximize2,
  ImageIcon,
  Languages,
  Presentation,
  ExternalLink,
  ImagePlus,
  ChevronRight,
  MessageSquare,
  Layout,
  Copy,
  CheckCircle,
  PenTool,
  LayoutTemplate,
} from 'lucide-react'
import { motion, AnimatePresence } from 'motion/react'
import DOMPurify from 'isomorphic-dompurify'
import { exportExcalidrawSceneToPngBlob } from '@/lib/client/excalidraw-export-image'
import { useLanguage } from '@/lib/i18n'
import { MarkdownContent } from '@/components/markdown-content'
import { toast } from 'sonner'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

// ── Custom Toast Helper ──────────────────────────────────────────────────────
const mToast = {
  success: (msg: string, options?: any) =>
    toast.success(msg, {
      ...options,
      className: 'memento-toast memento-toast-success',
    }),
  error: (msg: string, options?: any) =>
    toast.error(msg, {
      ...options,
      className: 'memento-toast memento-toast-error',
    }),
  loading: (msg: string, options?: any) =>
    toast.loading(msg, {
      ...options,
      className: 'memento-toast memento-toast-info',
    }),
}
import { useWebSearchAvailable } from '@/hooks/use-web-search-available'

import { HierarchicalNotebookSelector } from '@/components/hierarchical-notebook-selector'
import { scrapePageText } from '@/app/actions/scrape'
import { PersonasPanel } from '@/components/personas-panel'
import { STRUCTURE_LAYOUTS, type StructureLayout } from '@/lib/ai/structure-note'

// ── Helpers ──────────────────────────────────────────────────────────────────

function getMessageContent(msg: UIMessage): string {
  if (typeof (msg as any).content === 'string') return (msg as any).content
  if (msg.parts && Array.isArray(msg.parts)) {
    return msg.parts
      .filter((p: any) => p.type === 'text')
      .map((p: any) => p.text)
      .join('')
  }
  return ''
}

// ── Constants ─────────────────────────────────────────────────────────────────

const TONE_ICONS = [
  { id: 'professional', icon: Briefcase },
  { id: 'creative', icon: Palette },
  { id: 'academic', icon: GraduationCap },
  { id: 'casual', icon: Coffee },
] as const

interface ActionDef {
  id: string
  icon: any
  apiPath: string
  body: (content: string, images?: string[], lang?: string, format?: string) => any
  resultKey: string
  i18nKey: string
  isImageAction?: boolean
}

const ACTION_IDS = [
  {
    id: 'clarify',
    icon: Lightbulb,
    apiPath: '/api/ai/reformulate',
    body: (content: string, _images?: string[], _lang?: string, format?: string) => ({
      text: content,
      option: 'clarify',
      format: format || 'markdown',
    }),
    resultKey: 'reformulatedText',
    i18nKey: 'ai.action.clarify',
  },
  {
    id: 'shorten',
    icon: Minimize2,
    apiPath: '/api/ai/reformulate',
    body: (content: string, _images?: string[], _lang?: string, format?: string) => ({
      text: content,
      option: 'shorten',
      format: format || 'markdown',
    }),
    resultKey: 'reformulatedText',
    i18nKey: 'ai.action.shorten',
  },
  {
    id: 'improve',
    icon: AlignLeft,
    apiPath: '/api/ai/reformulate',
    body: (content: string, _images?: string[], _lang?: string, format?: string) => ({
      text: content,
      option: 'improve',
      format: format || 'markdown',
    }),
    resultKey: 'reformulatedText',
    i18nKey: 'ai.action.improve',
  },
  {
    id: 'translate',
    icon: Languages,
    apiPath: '/api/ai/reformulate',
    body: (content: string, _images?: string[], lang?: string, format?: string) => ({
      text: content,
      option: 'translate',
      language: lang || 'fr',
      format: format || 'markdown',
    }),
    resultKey: 'reformulatedText',
    i18nKey: 'ai.action.translate',
  },
  {
    id: 'markdown',
    icon: Wand2,
    apiPath: '/api/ai/transform-markdown',
    body: (content: string, _images?: string[], _lang?: string, _format?: string) => ({
      text: content,
    }),
    resultKey: 'transformedText',
    i18nKey: 'ai.action.toMarkdown',
  },
  {
    id: 'toRichText',
    icon: Wand2,
    apiPath: '/api/ai/convert-markdown',
    body: (content: string, _images?: string[], _lang?: string, _format?: string) => ({ content }),
    resultKey: 'html',
    i18nKey: 'ai.action.toRichText',
  },
  {
    id: 'describe-images',
    icon: ImageIcon,
    apiPath: '/api/ai/describe-image',
    body: (_content: string, images?: string[], lang?: string, _format?: string) => ({
      imageUrls: images || [],
      mode: 'description',
      language: lang || 'fr',
    }),
    resultKey: 'descriptions',
    i18nKey: 'ai.action.describeImages',
    isImageAction: true,
  },
]

/** API language names sent to `/api/ai/reformulate` for translate targets */
const TRANSLATE_LANGUAGE_OPTIONS: { api: string; labelKey: string }[] = [
  { api: 'French', labelKey: 'languages.targets.french' },
  { api: 'English', labelKey: 'languages.targets.english' },
  { api: 'Spanish', labelKey: 'languages.targets.spanish' },
  { api: 'German', labelKey: 'languages.targets.german' },
  { api: 'Persian', labelKey: 'languages.targets.persian' },
  { api: 'Portuguese', labelKey: 'languages.targets.portuguese' },
  { api: 'Italian', labelKey: 'languages.targets.italian' },
  { api: 'Chinese', labelKey: 'languages.targets.chinese' },
  { api: 'Japanese', labelKey: 'languages.targets.japanese' },
]

const SLIDE_SELECT =
  'w-full h-8 rounded-lg border border-border bg-background px-2 text-[13px] text-foreground outline-none cursor-pointer transition-shadow duration-150 focus-visible:ring-2 focus-visible:ring-ring/40'

const SLIDE_PURPOSES = [
  { value: 'auto', key: 'ai.generate.purposeAuto' },
  { value: 'proposal', key: 'ai.generate.purposeProposal' },
  { value: 'workshop', key: 'ai.generate.purposeWorkshop' },
  { value: 'course', key: 'ai.generate.purposeCourse' },
  { value: 'summary', key: 'ai.generate.purposeSummary' },
  { value: 'project', key: 'ai.generate.purposeProject' },
  { value: 'board', key: 'ai.generate.purposeBoard' },
  { value: 'pitch', key: 'ai.generate.purposePitch' },
  { value: 'strategy', key: 'ai.generate.purposeStrategy' },
]

const SLIDE_AUDIENCES = [
  { value: 'auto', key: 'ai.generate.audienceAuto' },
  { value: 'student', key: 'ai.generate.audienceStudent' },
  { value: 'team', key: 'ai.generate.audienceTeam' },
  { value: 'board', key: 'ai.generate.audienceBoard' },
  { value: 'client', key: 'ai.generate.audienceClient' },
  { value: 'general', key: 'ai.generate.audienceGeneral' },
]

// ── Types ─────────────────────────────────────────────────────────────────────

interface GenerateResult {
  type: 'slides' | 'diagram'
  canvasId?: string
  noteId?: string
  /** Slides: corrections the checks applied to the draft, one line per kind */
  fixes?: FixSummaryLine[]
}

export type AiPanelRequest = {
  nonce: number
  tab?: 'chat' | 'actions' | 'resource'
  scroll?: 'slides' | 'diagram'
  run?: 'clarify' | 'shorten' | 'improve'
  /** Prefills the chat input (switches to the chat tab) without sending it. */
  prompt?: string
}

interface ContextualAIChatProps {
  onClose: () => void
  noteTitle?: string
  noteContent?: string
  noteImages?: string[]
  noteId?: string
  /** Called when an action result should be injected into the note.
   * `options.asRichText` signals that newContent is HTML and the note should
   * switch out of markdown mode. */
  onApplyToNote?: (newContent: string, options?: { asRichText?: boolean }) => void
  /** Called when the user wants to undo the last injected action */
  onUndoLastAction?: () => void
  /** Whether the last action has been applied (so we can show undo) */
  lastActionApplied?: boolean
  /** Notebooks available for scope selection */
  notebooks?: Array<{ id: string; name: string; parentId?: string | null; trashedAt?: any }>
  /** Extra classes forwarded to the aside root element */
  className?: string
  /** How to embed generated diagram images (markdown vs rich text HTML) */
  diagramInsertFormat?: 'markdown' | 'html'
  /** Saves pending edits before a generation that reads the note from the server */
  onBeforeGenerate?: () => Promise<unknown>
  /** Opened from the editor (slash menu, mobile sheet): tab to show, section to reveal, action to start. */
  request?: AiPanelRequest | null
  /** Rendered inside a host panel (note inspector): no aside, header, width or expand overlay. */
  embedded?: boolean
}

/** Folded group of the inspector's AI tab: a heading button, the rows appear when opened. */
function AiGroup({
  id,
  title,
  open,
  onToggle,
  children,
}: {
  id: string
  title: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <section className="border-b border-border py-1">
      <h4>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`ai-group-${id}`}
          className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-start text-[13px] font-medium text-foreground transition-colors duration-150 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
        >
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <ChevronRight
            size={14}
            className={cn(
              'shrink-0 text-faint-foreground transition-transform duration-150 rtl:rotate-180 motion-reduce:transition-none',
              open && 'rotate-90 rtl:rotate-90',
            )}
            aria-hidden
          />
        </button>
      </h4>
      {open && (
        <div id={`ai-group-${id}`} className="space-y-1 pb-1 pt-0.5">
          {children}
        </div>
      )}
    </section>
  )
}

function CopyPreviewButton({ text }: { text: string }) {
  const { t } = useLanguage()
  const [copied, setCopied] = useState(false)
  const handleCopy = () => {
    if (!text) return
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    ta.style.top = '-9999px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.focus()
    ta.setSelectionRange(0, ta.value.length)
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      // fall back to the Clipboard API below
    }
    document.body.removeChild(ta)
    if (!ok) {
      try {
        navigator.clipboard.writeText(text)
      } catch {
        // clipboard access refused: nothing else to try
      }
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <Button variant="outline" size="sm" onClick={handleCopy}>
      {copied ? <CheckCircle className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      {copied ? t('ai.copied') : t('ai.copy')}
    </Button>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ContextualAIChat({
  onClose,
  noteTitle,
  noteContent,
  noteImages,
  noteId,
  onApplyToNote,
  onUndoLastAction,
  lastActionApplied = false,
  notebooks = [],
  className,
  diagramInsertFormat = 'markdown',
  onBeforeGenerate,
  request,
  embedded = false,
}: ContextualAIChatProps) {
  const { t, language } = useLanguage()
  const webSearchAvailable = useWebSearchAvailable()
  const { requestAiConsent } = useAiConsent()

  const [activeTab, setActiveTab] = useState<'chat' | 'actions' | 'resource'>('actions')
  const [selectedTone, setSelectedTone] = useState('professional')
  const [input, setInput] = useState('')
  const [chatScope, setChatScope] = useState<'note' | 'all' | string>('note')
  const [webSearch, setWebSearch] = useState(false)
  const [expanded, setExpanded] = useState(false)

  // Action state
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [actionPreview, setActionPreview] = useState<{
    label: string
    text: string
    asRichText?: boolean
    append?: boolean
    isHtml?: boolean
  } | null>(null)
  const [showStructure, setShowStructure] = useState(false)
  // The three groups of the "Actions" tab start folded; the presentation settings live in a dialog.
  const [openGroups, setOpenGroups] = useState({ rewrite: false, review: false, create: false })
  const toggleGroup = (id: keyof typeof openGroups) =>
    setOpenGroups((g) => ({ ...g, [id]: !g[id] }))
  const [showSlidesDialog, setShowSlidesDialog] = useState(false)
  const [showDiagramOptions, setShowDiagramOptions] = useState(false)
  const [structureLayout, setStructureLayout] = useState<StructureLayout>('auto')
  const [structureToc, setStructureToc] = useState(false)
  /** The structured version is in the note (shown full width, with the real blocks); "Revenir" undoes it. */
  const [structureApplied, setStructureApplied] = useState(false)
  const [showLangPicker, setShowLangPicker] = useState(false)
  const [translateTarget, setTranslateTarget] = useState('')

  // Generate slides / diagram state
  const [generateLoading, setGenerateLoading] = useState<'slides' | 'diagram' | null>(null)
  const [generateProgress, setGenerateProgress] = useState(0)
  const [generateResult, setGenerateResult] = useState<GenerateResult | null>(null)
  const [customLangInput, setCustomLangInput] = useState('')
  // Generation options
  const [slideTheme, setSlideTheme] = useState<'auto' | SlideThemeId>('auto')
  const [slidePurpose, setSlidePurpose] = useState('auto')
  const [slideAudience, setSlideAudience] = useState('auto')
  const [slideCount, setSlideCount] = useState('auto')
  const [diagramType, setDiagramType] = useState('auto')
  const [diagramStyle, setDiagramStyle] = useState('polished')
  const [diagramEmbedLoading, setDiagramEmbedLoading] = useState(false)

  // Resource tab state
  const [resourceUrl, setResourceUrl] = useState('')
  const [resourceText, setResourceText] = useState('')
  const [resourceScraping, setResourceScraping] = useState(false)
  const [resourceMode, setResourceMode] = useState<'replace' | 'complete' | 'merge'>('complete')
  const [resourcePreview, setResourcePreview] = useState<{ text: string; source: string } | null>(
    null,
  )
  const [resourceEnriching, setResourceEnriching] = useState(false)
  // hoveredMsgId: which chat message shows inject actions
  const [hoveredMsgId, setHoveredMsgId] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const chatInputRef = useRef<HTMLTextAreaElement>(null)

  const transport = useRef(new DefaultChatTransport({ api: '/api/chat' })).current

  const buildChatBody = () => {
    const body: Record<string, any> = {
      language,
      webSearch,
      format: diagramInsertFormat || 'markdown',
    }
    if (chatScope === 'note') {
      body.noteContext = {
        title: noteTitle || '',
        content: noteContent || '',
        tone: selectedTone,
        images: noteImages || [],
      }
      body.noteId = noteId
    } else if (chatScope !== 'all') {
      body.notebookId = chatScope
    }
    return body
  }

  const { messages, sendMessage, status, stop } = useChat({ transport })

  const lastMsg = messages[messages.length - 1]
  const lastMsgHasContent = lastMsg?.role === 'assistant' && !!getMessageContent(lastMsg)
  const isLoading = (status === 'submitted' || status === 'streaming') && !lastMsgHasContent

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, resourcePreview])

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('contextual-ai-visibility', { detail: true }))
    return () => {
      window.dispatchEvent(new CustomEvent('contextual-ai-visibility', { detail: false }))
    }
  }, [])

  // ── Chat send ───────────────────────────────────────────────────────────────
  const handleSend = async () => {
    const text = input.trim()
    if (!text || isLoading) return

    // GDPR AI Consent Check
    const consented = await requestAiConsent()
    if (!consented) return

    try {
      await sendMessage({ text }, { body: buildChatBody() })
    } catch (error: any) {
      console.error('Chat send error:', error)
      toast.error(t('chat.assistantError'))
    }
  }

  // ── Action execution ────────────────────────────────────────────────────────
  const handleAction = async (action: ActionDef, targetLang?: string) => {
    // GDPR AI Consent Check
    const consented = await requestAiConsent()
    if (!consented) return

    if (action.isImageAction) {
      if (!noteImages || noteImages.length === 0) {
        mToast.error(t('ai.noImagesError'))
        return
      }
      setActionLoading(action.id)
      setActionPreview(null)
      try {
        const res = await fetch(action.apiPath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action.body('', noteImages, language)),
        })
        const data = await res.json()
        if (!res.ok)
          throw new Error(data.errorKey ? t(data.errorKey) : data.error || t('ai.genericError'))
        const descs = data.descriptions || []
        let resultText = descs
          .map((d: any) =>
            noteImages.length > 1
              ? `**${t('ai.imageHeading', { index: d.index + 1 })}**\n\n${d.description}`
              : d.description,
          )
          .join('\n\n')
        if (data.combinedSummary) {
          resultText += `\n\n---\n${t('ai.inlineSummaryMarkdown')} ${data.combinedSummary}`
        }
        // Descriptions are added after the note, never in place of it.
        setActionPreview({ label: t(action.i18nKey), text: resultText, append: true })
      } catch (e: any) {
        mToast.error(e.message || t('ai.actionError'))
      } finally {
        setActionLoading(null)
      }
      return
    }

    const wc = (noteContent || '').split(/\s+/).filter(Boolean).length
    if (!noteContent || wc < 5) {
      mToast.error(t('ai.minWordsError'))
      return
    }
    setActionLoading(action.id)
    setActionPreview(null)
    try {
      const format = diagramInsertFormat || 'markdown'
      const res = await fetch(action.apiPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action.body(noteContent, undefined, targetLang || language, format)),
      })
      const data = await res.json()
      if (!res.ok)
        throw new Error(data.errorKey ? t(data.errorKey) : data.error || t('ai.genericError'))
      const result = data[action.resultKey] || ''
      setActionPreview({
        label: t(action.i18nKey),
        text: result,
        asRichText: action.id === 'toRichText',
      })
    } catch (e: any) {
      mToast.error(e.message || t('ai.actionError'))
    } finally {
      setActionLoading(null)
    }
  }

  /** "Structure the note": re-layout with the editor's blocks, wording kept (see lib/ai/structure-note). */
  const handleStructure = async () => {
    const consented = await requestAiConsent()
    if (!consented) return
    const wc = (noteContent || '')
      .replace(/<[^>]+>/g, ' ')
      .split(/\s+/)
      .filter(Boolean).length
    if (!noteContent || wc < 20) {
      mToast.error(t('ai.minWordsError'))
      return
    }
    setActionLoading('structure')
    setActionPreview(null)
    setStructureApplied(false)
    try {
      const res = await fetch('/api/ai/structure-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: noteContent, layout: structureLayout, toc: structureToc }),
      })
      const data = await res.json()
      if (!res.ok)
        throw new Error(
          data.errorKey ? t(data.errorKey, data.params) : data.error || t('ai.genericError'),
        )
      const html: string = data.html || ''
      if (onApplyToNote) {
        // The real preview is the note itself: every block renders as in the editor, full width.
        onApplyToNote(html)
        setStructureApplied(true)
      } else {
        setActionPreview({ label: t('ai.action.toMarkdown'), text: html, isHtml: true })
      }
    } catch (e: any) {
      mToast.error(e.message || t('ai.actionError'))
    } finally {
      setActionLoading(null)
    }
  }

  const handleApplyPreview = () => {
    if (!actionPreview || !onApplyToNote) return
    if (actionPreview.append) {
      const addition =
        diagramInsertFormat === 'html'
          ? markdownToNoteHtml(actionPreview.text)
          : `\n\n${actionPreview.text}`
      onApplyToNote(`${noteContent ?? ''}${addition}`)
    } else {
      onApplyToNote(actionPreview.text, { asRichText: actionPreview.asRichText })
    }
    setActionPreview(null)
    mToast.success(t('ai.appliedToNote'))
  }

  const handleDiscardPreview = () => setActionPreview(null)

  // ── Generate slides / diagram ────────────────────────────────────────────────

  const generatePollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const generateProgressRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Fake progress bar: fast up to 30%, then slows, caps at 90% until done
  const startProgressBar = () => {
    setGenerateProgress(0)
    let current = 0
    if (generateProgressRef.current) clearInterval(generateProgressRef.current)
    generateProgressRef.current = setInterval(() => {
      current += current < 30 ? 3 : current < 60 ? 1.2 : current < 80 ? 0.4 : 0.1
      if (current >= 90) {
        clearInterval(generateProgressRef.current!)
        current = 90
      }
      setGenerateProgress(Math.min(current, 90))
    }, 300)
  }
  const finishProgressBar = () => {
    if (generateProgressRef.current) clearInterval(generateProgressRef.current)
    setGenerateProgress(100)
    setTimeout(() => setGenerateProgress(0), 600)
  }

  const handleGenerate = async (type: 'slides' | 'diagram') => {
    if (!noteId) {
      mToast.error(t('ai.generate.noNoteId'))
      return
    }
    // GDPR AI Consent Check
    const consented = await requestAiConsent()
    if (!consented) return
    setGenerateLoading(type)
    setGenerateResult(null)
    startProgressBar()
    // The generator reads the saved note: save pending edits first.
    try {
      await onBeforeGenerate?.()
    } catch {
      // Generate from the last saved version rather than not at all.
    }

    const toastId = mToast.loading(
      type === 'slides' ? t('ai.generateSlidesLoading') : t('ai.generateDiagramLoading'),
      { duration: Infinity },
    )

    try {
      const res = await fetch('/api/agents/run-for-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noteId,
          type: type === 'slides' ? 'slide-generator' : 'excalidraw-generator',
          theme: type === 'slides' ? slideTheme : diagramType,
          style: type === 'slides' ? undefined : diagramStyle,
          language: language === 'fr' ? 'French' : 'English',
          purpose: type === 'slides' ? slidePurpose : undefined,
          audience: type === 'slides' ? slideAudience : undefined,
          slideCount:
            type === 'slides' && slideCount !== 'auto' ? parseInt(slideCount, 10) : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        mToast.error(data.errorKey ? t(data.errorKey) : data.error || t('ai.errorShort'), {
          id: toastId,
        })
        setGenerateLoading(null)
        return
      }

      const { agentId } = data as { agentId: string }

      if (generatePollRef.current) clearInterval(generatePollRef.current)
      let pollCount = 0
      const MAX_POLLS = 200 // 200 × 3s = 10 min safety timeout
      generatePollRef.current = setInterval(async () => {
        pollCount++
        if (pollCount > MAX_POLLS) {
          clearInterval(generatePollRef.current!)
          generatePollRef.current = null
          finishProgressBar()
          setGenerateLoading(null)
          mToast.error(t('ai.errorShort'), { id: toastId })
          return
        }
        try {
          const pollRes = await fetch(`/api/agents/run-for-note?agentId=${agentId}`)
          const poll = await pollRes.json()

          if (poll.status === 'success') {
            clearInterval(generatePollRef.current!)
            generatePollRef.current = null
            finishProgressBar()
            setGenerateLoading(null)
            setGenerateResult({
              type,
              canvasId: poll.canvasId,
              noteId: poll.noteId,
              fixes: type === 'slides' ? summarizeFixes(poll.fixes) : undefined,
            })
            mToast.success(t('ai.readyToast'), { id: toastId })
          } else if (poll.status === 'failure') {
            clearInterval(generatePollRef.current!)
            generatePollRef.current = null
            finishProgressBar()
            setGenerateLoading(null)
            mToast.error(poll.error || t('ai.errorShort'), { id: toastId })
          }
        } catch {
          // transient polling error: try again at the next tick
        }
      }, 3000)
    } catch {
      mToast.error(t('ai.errorShort'), { id: toastId })
      finishProgressBar()
      setGenerateLoading(null)
    }
  }

  const buildDiagramImageSnippet = (imageUrl: string, alt: string) => {
    if (diagramInsertFormat === 'html') {
      return `\n<p><img src="${imageUrl}" alt="${alt}" loading="lazy" style="max-width:100%;height:auto;border-radius:8px;" /></p>\n`
    }
    return `\n\n![${alt}](${imageUrl})\n\n`
  }

  const handleEmbedDiagramInNote = async (canvasId: string) => {
    if (!onApplyToNote) return
    setDiagramEmbedLoading(true)
    try {
      const res = await fetch(`/api/canvas?id=${encodeURIComponent(canvasId)}`)
      const data = await res.json()
      if (!res.ok || !data.canvas?.data) throw new Error()
      const blob = await exportExcalidrawSceneToPngBlob(data.canvas.data)
      if (!blob) throw new Error()
      const fd = new FormData()
      fd.append('file', blob, `diagram-${canvasId.slice(-8)}.png`)
      const up = await fetch('/api/upload', { method: 'POST', body: fd })
      const upJson = await up.json()
      if (!up.ok || !upJson.url) throw new Error()
      const alt = t('ai.generate.diagramImageAlt')
      onApplyToNote(`${noteContent ?? ''}${buildDiagramImageSnippet(upJson.url as string, alt)}`)
      mToast.success(t('ai.generate.insertedInNote'))
    } catch (e) {
      mToast.error(t('ai.generate.insertExportError'))
    } finally {
      setDiagramEmbedLoading(false)
    }
  }

  // Requests from the editor (slash menu "/", mobile action sheet)
  const handleActionRef = useRef(handleAction)
  handleActionRef.current = handleAction
  useEffect(() => {
    if (!request) return
    if (request.prompt) {
      // Prefill only: the person reviews the question and sends it (no AI call here).
      setActiveTab('chat')
      setInput(request.prompt)
      const id = window.setTimeout(() => {
        const el = chatInputRef.current
        if (!el) return
        el.focus()
        el.setSelectionRange(el.value.length, el.value.length)
      }, 200)
      return () => window.clearTimeout(id)
    }
    setActiveTab(request.tab ?? 'actions')
    if (request.run) {
      const action = ACTION_IDS.find((a) => a.id === request.run)
      if (action) void handleActionRef.current(action)
    }
    if (request.scroll === 'slides') {
      setShowSlidesDialog(true)
    } else if (request.scroll === 'diagram') {
      setOpenGroups((g) => ({ ...g, create: true }))
      setShowDiagramOptions(true)
      const id = window.setTimeout(() => {
        document
          .querySelector('[data-ai-section="diagram"]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 250)
      return () => window.clearTimeout(id)
    }
  }, [request?.nonce]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Resource tab handlers ────────────────────────────────────────────────────

  const handleScrapeUrl = async () => {
    if (!resourceUrl.trim()) return
    setResourceScraping(true)
    try {
      const result = await scrapePageText(resourceUrl.trim())
      if (!result) {
        mToast.error(t('ai.resource.failedToLoadUrl'))
        return
      }
      setResourceText(result.text)
      mToast.success(t('ai.resource.pageLoaded', { title: result.title.slice(0, 40) }))
    } catch {
      mToast.error(t('ai.resource.pageLoadError'))
    } finally {
      setResourceScraping(false)
    }
  }

  const handleResourcePreview = async () => {
    if (!resourceText.trim()) {
      mToast.error(t('ai.resource.pasteOrUrlFirst'))
      return
    }
    if (resourceMode === 'replace') {
      setResourcePreview({ text: resourceText, source: 'paste' })
      return
    }

    // GDPR AI Consent Check
    const consented = await requestAiConsent()
    if (!consented) return

    setResourceEnriching(true)
    try {
      const res = await fetch('/api/ai/enrich-from-resource', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          existingContent: noteContent || '',
          resourceText: resourceText.trim(),
          mode: resourceMode,
          language,
          format: diagramInsertFormat || 'markdown',
        }),
      })
      const data = await res.json()
      if (!res.ok)
        throw new Error(
          data.errorKey ? t(data.errorKey) : data.error || t('ai.resource.enrichError'),
        )
      if (data.nothingNew) {
        toast(t('ai.resource.nothingNew'))
        return
      }
      setResourcePreview({ text: data.enrichedContent, source: resourceMode })
    } catch (e: any) {
      mToast.error(e.message || t('ai.resource.enrichError'))
    } finally {
      setResourceEnriching(false)
    }
  }

  const handleApplyResourcePreview = () => {
    if (!resourcePreview || !onApplyToNote) return
    onApplyToNote(resourcePreview.text)
    setResourcePreview(null)
    setResourceText('')
    setResourceUrl('')
    mToast.success(t('ai.resource.contentApplied'))
  }

  const handleInjectFromChat = async (msgText: string, mode: 'replace' | 'complete' | 'merge') => {
    setResourceText(msgText)
    setResourceMode(mode)

    if (mode === 'replace') {
      setResourcePreview({ text: msgText, source: 'chat' })
      return
    }

    // GDPR AI Consent Check
    const consented = await requestAiConsent()
    if (!consented) return

    setResourceEnriching(true)
    try {
      const res = await fetch('/api/ai/enrich-from-resource', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          existingContent: noteContent || '',
          resourceText: msgText,
          mode,
          language,
          format: diagramInsertFormat || 'markdown',
        }),
      })
      const data = await res.json()
      if (!res.ok)
        throw new Error(data.errorKey ? t(data.errorKey) : data.error || t('ai.genericError'))
      if (data.nothingNew) {
        toast(t('ai.resource.nothingNew'))
        return
      }
      setResourcePreview({ text: data.enrichedContent, source: mode })
    } catch (e: any) {
      mToast.error(e.message || t('ai.resource.enrichErrorShort'))
    } finally {
      setResourceEnriching(false)
    }
  }

  const SECTION_TITLE = 'text-xs font-medium text-muted-foreground'
  const FIELD =
    'w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-[13px] text-foreground outline-none transition-shadow duration-150 placeholder:text-faint-foreground focus-visible:ring-2 focus-visible:ring-ring/40'
  const ROW_BTN =
    'flex h-8 w-full items-center gap-2 rounded-md px-2 text-start text-[13px] text-foreground transition-colors duration-150 hover:bg-accent disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
  const tabs = [
    { id: 'actions' as const, label: t('ai.assistantTabActions') },
    { id: 'chat' as const, label: t('ai.chatTab') },
    { id: 'resource' as const, label: t('ai.resourceTab') },
  ]

  const body = (
    <>
      {/* Tabs — segmented control; inside the inspector (already a segmented row) a lighter text tab row */}
      <div className={cn('shrink-0', embedded ? 'border-b border-border px-3' : 'px-3 py-2')}>
        <div
          role="radiogroup"
          aria-label={t('ai.assistantTitle')}
          className={cn('flex', embedded ? 'gap-3' : 'rounded-lg bg-muted p-0.5')}
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="radio"
              aria-checked={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'truncate text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                embedded
                  ? cn(
                      '-mb-px h-9 border-b-2 px-0.5',
                      activeTab === tab.id
                        ? 'border-foreground font-medium text-foreground'
                        : 'border-transparent text-muted-foreground hover:text-foreground',
                    )
                  : cn(
                      'h-7 flex-1 rounded-md px-2.5',
                      activeTab === tab.id
                        ? 'bg-background text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                        : 'text-muted-foreground hover:text-foreground',
                    ),
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 flex flex-col min-h-0 relative">
        {actionPreview && (
          <div className="absolute inset-0 z-20 flex flex-col bg-background animate-in fade-in duration-150">
            <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
              <p className="truncate text-[13px] font-medium text-foreground">
                {actionPreview.label}
              </p>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleDiscardPreview}
                className="text-muted-foreground"
                title={t('ai.cancel')}
                aria-label={t('ai.cancel')}
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
              <div className="text-sm leading-relaxed text-foreground">
                {actionPreview.isHtml ? (
                  <div
                    className="structure-preview prose prose-sm dark:prose-invert max-w-none"
                    dir="auto"
                    dangerouslySetInnerHTML={{
                      __html: DOMPurify.sanitize(actionPreview.text).replace(
                        /<div data-type="outline-block"><\/div>/g,
                        `<div data-type="outline-block" data-label="${t('ai.structure.tocPreview').replace(/"/g, '&quot;')}"></div>`,
                      ),
                    }}
                  />
                ) : actionPreview.asRichText ? (
                  <div
                    className="prose prose-sm dark:prose-invert max-w-none"
                    dir="auto"
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(actionPreview.text) }}
                  />
                ) : (
                  <MarkdownContent content={actionPreview.text} />
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 border-t border-border p-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDiscardPreview}
                className="text-muted-foreground"
              >
                {t('ai.cancel')}
              </Button>
              <CopyPreviewButton text={actionPreview.text} />
              <Button size="sm" onClick={handleApplyPreview} className="ms-auto">
                {actionPreview?.append ? t('ai.appendToNote') : t('ai.applyToNote')}
              </Button>
            </div>
          </div>
        )}

        {resourcePreview && (
          <div className="absolute inset-0 z-20 flex flex-col bg-background animate-in fade-in duration-150">
            <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
              <p className="truncate text-[13px] font-medium text-foreground">
                {resourcePreview.source === 'chat'
                  ? t('ai.resourcePreviewInjectFromChat')
                  : t('ai.resourcePreviewAiTitle')}
              </p>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setResourcePreview(null)}
                className="text-muted-foreground"
                title={t('ai.cancel')}
                aria-label={t('ai.cancel')}
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
              <div className="text-sm leading-relaxed text-foreground">
                <MarkdownContent content={resourcePreview.text} />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 border-t border-border p-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setResourcePreview(null)}
                className="text-muted-foreground"
              >
                {t('ai.cancel')}
              </Button>
              <CopyPreviewButton text={resourcePreview.text} />
              <Button size="sm" onClick={handleApplyResourcePreview} className="ms-auto">
                {actionPreview?.append ? t('ai.appendToNote') : t('ai.applyToNote')}
              </Button>
            </div>
          </div>
        )}

        <div className="flex-1 flex flex-col min-h-0 relative">
          <AnimatePresence mode="wait" initial={false}>
            {activeTab === 'chat' && (
              <motion.div
                key="chat"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex flex-col flex-1 h-full min-h-0 overflow-hidden"
              >
                <div className="flex-1 overflow-y-auto px-3 pb-3 pt-1 custom-scrollbar space-y-4 min-h-0">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={SECTION_TITLE}>{t('ai.writingTone')}</span>
                      <div
                        className="flex items-center gap-0.5"
                        role="radiogroup"
                        aria-label={t('ai.writingTone')}
                      >
                        {TONE_ICONS.map((tone) => {
                          const Icon = tone.icon
                          const selected = selectedTone === tone.id
                          return (
                            <button
                              key={tone.id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setSelectedTone(tone.id)}
                              title={t(`ai.tones.${tone.id}`)}
                              aria-label={t(`ai.tones.${tone.id}`)}
                              className={cn(
                                'flex size-7 items-center justify-center rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                selected
                                  ? 'bg-accent text-foreground'
                                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                              )}
                            >
                              <Icon size={14} />
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setChatScope('note')}
                      aria-pressed={chatScope === 'note'}
                      className={cn(
                        ROW_BTN,
                        'justify-between',
                        chatScope === 'note'
                          ? 'bg-accent'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <BookOpen
                          size={14}
                          className="shrink-0 text-muted-foreground"
                          aria-hidden
                        />
                        <span className="truncate">{t('ai.thisNote')}</span>
                      </span>
                      {chatScope === 'note' && (
                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                          {t('ai.scopeAutoBadge')}
                        </span>
                      )}
                    </button>

                    <div className="flex items-center gap-2 px-2">
                      <div className="h-px flex-1 bg-border" />
                      <span className="text-xs text-muted-foreground">
                        {t('ai.chatPanelNotebookPlus')}
                      </span>
                      <div className="h-px flex-1 bg-border" />
                    </div>

                    <HierarchicalNotebookSelector
                      notebooks={(notebooks || []).filter((nb) => !nb.trashedAt)}
                      selectedId={chatScope !== 'note' && chatScope !== 'all' ? chatScope : null}
                      onSelect={(id) => setChatScope(id)}
                      placeholder={t('ai.chatNotebookSelectPlaceholder')}
                      className="w-full"
                      size="sm"
                      dropUp
                    />
                  </div>

                  {messages.length === 0 && (
                    <div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
                      <MessageSquare size={16} className="text-faint-foreground" aria-hidden />
                      <p className="text-[13px] leading-relaxed text-muted-foreground">
                        {t('ai.welcomeMsg')}
                      </p>
                    </div>
                  )}

                  {messages.map((msg: UIMessage) => {
                    const content = getMessageContent(msg)
                    if (msg.role === 'assistant' && !content) return null
                    const isAssistant = msg.role === 'assistant'
                    if (!isAssistant) {
                      return (
                        <div key={msg.id} className="flex justify-end">
                          <div className="max-w-[85%] rounded-lg bg-muted px-3 py-2 text-[13px] leading-relaxed text-foreground">
                            <p className="whitespace-pre-wrap">{content}</p>
                          </div>
                        </div>
                      )
                    }
                    const showInject =
                      !!onApplyToNote && (hoveredMsgId === msg.id || messages.at(-1)?.id === msg.id)
                    return (
                      <div
                        key={msg.id}
                        className="group/msg flex gap-2"
                        onMouseEnter={() => setHoveredMsgId(msg.id)}
                        onMouseLeave={() => setHoveredMsgId(null)}
                        onFocus={() => setHoveredMsgId(msg.id)}
                      >
                        <Bot className="mt-0.5 size-4 shrink-0 text-ai" aria-hidden />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm leading-relaxed text-foreground">
                            <MarkdownContent content={content} />
                          </div>
                          {showInject && (
                            <div className="mt-1.5 flex flex-wrap gap-1 opacity-0 transition-opacity duration-150 group-hover/msg:opacity-100 group-focus-within/msg:opacity-100 motion-reduce:transition-none">
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => handleInjectFromChat(content, 'replace')}
                              >
                                {t('ai.injectReplace')}
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => handleInjectFromChat(content, 'complete')}
                              >
                                {t('ai.injectComplete')}
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => handleInjectFromChat(content, 'merge')}
                              >
                                {t('ai.injectMerge')}
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  {isLoading && (
                    <div className="flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin text-ai" aria-hidden />
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <div className="shrink-0 border-t border-border p-3">
                  <div className="rounded-lg border border-border bg-background transition-shadow duration-150 focus-within:ring-2 focus-within:ring-ring/40">
                    <textarea
                      ref={chatInputRef}
                      rows={3}
                      placeholder={t('ai.chatPlaceholder')}
                      aria-label={t('ai.chatPlaceholder')}
                      className="block w-full resize-none bg-transparent px-3 pt-2.5 text-sm leading-relaxed text-foreground outline-none focus-visible:outline-none placeholder:text-faint-foreground"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          handleSend()
                        }
                      }}
                      disabled={isLoading}
                    />
                    <div className="flex items-center justify-between gap-2 px-1.5 pb-1.5">
                      <div className="flex min-w-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => webSearchAvailable && setWebSearch(!webSearch)}
                          aria-pressed={webSearch}
                          disabled={!webSearchAvailable}
                          className={cn(
                            'text-muted-foreground',
                            webSearch && 'bg-ai-soft text-ai hover:text-ai',
                          )}
                          title={webSearch ? t('ai.webSearchEnabled') : t('ai.webSearchDisabled')}
                          aria-label={
                            webSearch ? t('ai.webSearchEnabled') : t('ai.webSearchDisabled')
                          }
                        >
                          <Globe className="size-4" />
                        </Button>
                        <span className="truncate text-xs text-muted-foreground">
                          {t('ai.newLineHint')}
                        </span>
                      </div>
                      {isLoading ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => stop()}
                          className="text-destructive hover:text-destructive"
                          title={t('noteInspector.chat.stop')}
                          aria-label={t('noteInspector.chat.stop')}
                        >
                          <Square className="size-4" />
                        </Button>
                      ) : (
                        <Button
                          size="icon-sm"
                          onClick={handleSend}
                          disabled={!input.trim()}
                          className="bg-ai text-ai-foreground hover:bg-ai/90"
                          title={t('general.send')}
                          aria-label={t('general.send')}
                        >
                          <Send className="size-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'actions' && (
              <motion.div
                key="actions"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex flex-col flex-1 h-full min-h-0 overflow-y-auto px-3 pb-6 pt-1 space-y-5 custom-scrollbar"
              >
                {lastActionApplied && onUndoLastAction && (
                  <Button variant="outline" size="sm" onClick={onUndoLastAction} className="w-full">
                    <RotateCcw className="size-3.5" /> {t('ai.undoLastAction')}
                  </Button>
                )}

                <div className="flex flex-col border-t border-border">
                  <AiGroup
                    id="rewrite"
                    title={t('ai.groupRewrite')}
                    open={openGroups.rewrite}
                    onToggle={() => toggleGroup('rewrite')}
                  >
                    {ACTION_IDS.filter(
                      (a) =>
                        a.id !== 'markdown' &&
                        a.id !== 'toRichText' &&
                        (a.id !== 'describe-images' || (noteImages?.length ?? 0) > 0),
                    ).map((action) => {
                      const loading = actionLoading === action.id
                      const isActive = action.id === 'translate' && showLangPicker
                      const Icon = action.icon
                      return (
                        <div key={action.id}>
                          <button
                            type="button"
                            onClick={() =>
                              action.id === 'translate'
                                ? setShowLangPicker((v) => !v)
                                : handleAction(action)
                            }
                            disabled={!!actionLoading}
                            aria-expanded={action.id === 'translate' ? showLangPicker : undefined}
                            title={
                              action.id === 'improve' ? t('ai.structure.improveHint') : undefined
                            }
                            className={cn(ROW_BTN, isActive && 'bg-accent')}
                          >
                            {loading ? (
                              <Loader2 size={15} className="shrink-0 animate-spin text-ai" />
                            ) : (
                              <Icon size={15} className="shrink-0 text-muted-foreground" />
                            )}
                            <span className="flex-1 truncate">{t(action.i18nKey)}</span>
                            {action.id === 'translate' && (
                              <ChevronRight
                                size={14}
                                className={cn(
                                  'shrink-0 text-faint-foreground transition-transform duration-150 rtl:rotate-180',
                                  showLangPicker && 'rotate-90 rtl:rotate-90',
                                )}
                              />
                            )}
                          </button>

                          {action.id === 'translate' && (
                            <AnimatePresence initial={false}>
                              {showLangPicker && (
                                <motion.div
                                  key="lang-picker"
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.16, ease: 'easeOut' }}
                                  className="overflow-hidden"
                                >
                                  <div className="ms-6 mt-1 mb-2 space-y-2.5 border-s border-border ps-3">
                                    <div className="flex flex-wrap gap-1">
                                      {TRANSLATE_LANGUAGE_OPTIONS.map(({ api, labelKey }) => (
                                        <button
                                          key={api}
                                          type="button"
                                          aria-pressed={translateTarget === api}
                                          onClick={() => setTranslateTarget(api)}
                                          className={cn(
                                            'h-7 rounded-md px-2 text-xs transition-colors duration-150',
                                            translateTarget === api
                                              ? 'bg-primary text-primary-foreground'
                                              : 'bg-muted text-muted-foreground hover:text-foreground',
                                          )}
                                        >
                                          {t(labelKey)}
                                        </button>
                                      ))}
                                    </div>
                                    <label className="block space-y-1">
                                      <span className={SECTION_TITLE}>{t('ai.otherLanguage')}</span>
                                      <input
                                        type="text"
                                        value={customLangInput}
                                        onChange={(e) => {
                                          setCustomLangInput(e.target.value)
                                          setTranslateTarget(e.target.value)
                                        }}
                                        placeholder={t('languages.customPlaceholder')}
                                        className={FIELD}
                                      />
                                    </label>
                                    <Button
                                      size="sm"
                                      onClick={() =>
                                        handleAction(
                                          ACTION_IDS.find((a) => a.id === 'translate')!,
                                          translateTarget,
                                        )
                                      }
                                      disabled={!translateTarget || !!actionLoading}
                                      className="w-full"
                                    >
                                      <Languages className="size-3.5" /> {t('ai.translateNow')}
                                    </Button>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          )}
                        </div>
                      )
                    })}

                    {diagramInsertFormat === 'html' ? (
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowStructure((v) => !v)}
                          disabled={!!actionLoading}
                          aria-expanded={showStructure}
                          title={t('ai.structure.rowHint')}
                          className={cn(ROW_BTN, showStructure && 'bg-accent')}
                        >
                          {actionLoading === 'structure' ? (
                            <Loader2 size={15} className="shrink-0 animate-spin text-ai" />
                          ) : (
                            <LayoutTemplate size={15} className="shrink-0 text-muted-foreground" />
                          )}
                          <span className="flex-1 truncate">{t('ai.action.toMarkdown')}</span>
                          <ChevronRight
                            size={14}
                            className={cn(
                              'shrink-0 text-faint-foreground transition-transform duration-150 rtl:rotate-180',
                              showStructure && 'rotate-90 rtl:rotate-90',
                            )}
                          />
                        </button>
                        <AnimatePresence initial={false}>
                          {showStructure && (
                            <motion.div
                              key="structure-options"
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.16, ease: 'easeOut' }}
                              className="overflow-hidden"
                            >
                              <div className="ms-6 mt-1 mb-2 space-y-3 border-s border-border ps-3">
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                  {t('ai.structure.intro')}
                                </p>
                                <div className="space-y-1.5">
                                  <span className={SECTION_TITLE}>
                                    {t('ai.structure.layoutLabel')}
                                  </span>
                                  <div
                                    className="grid grid-cols-2 gap-1"
                                    role="radiogroup"
                                    aria-label={t('ai.structure.layoutLabel')}
                                  >
                                    {STRUCTURE_LAYOUTS.map((id) => (
                                      <button
                                        key={id}
                                        type="button"
                                        role="radio"
                                        aria-checked={structureLayout === id}
                                        onClick={() => setStructureLayout(id)}
                                        className={cn(
                                          'h-7 truncate rounded-md px-2 text-start text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                          structureLayout === id
                                            ? 'bg-primary text-primary-foreground'
                                            : 'bg-muted text-muted-foreground hover:text-foreground',
                                        )}
                                      >
                                        {t(`ai.structure.layouts.${id}`)}
                                      </button>
                                    ))}
                                  </div>
                                  <p className="text-xs leading-relaxed text-muted-foreground">
                                    {t(`ai.structure.layoutHints.${structureLayout}`)}
                                  </p>
                                </div>
                                <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                                  <input
                                    type="checkbox"
                                    checked={structureToc}
                                    onChange={(e) => setStructureToc(e.target.checked)}
                                    className="size-3.5 accent-primary"
                                  />
                                  {t('ai.structure.toc')}
                                </label>
                                {structureApplied && lastActionApplied && onUndoLastAction && (
                                  <div
                                    className="space-y-2 rounded-lg bg-muted px-3 py-2.5"
                                    role="status"
                                  >
                                    <p className="text-xs leading-relaxed text-foreground">
                                      {t('ai.structure.applied')}
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 flex-1 whitespace-nowrap text-xs"
                                        onClick={() => {
                                          onUndoLastAction()
                                          setStructureApplied(false)
                                        }}
                                      >
                                        <RotateCcw className="size-3" /> {t('ai.structure.revert')}
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 flex-1 whitespace-nowrap text-xs"
                                        onClick={() => setStructureApplied(false)}
                                      >
                                        <Check className="size-3" /> {t('ai.structure.keep')}
                                      </Button>
                                    </div>
                                  </div>
                                )}
                                <Button
                                  size="sm"
                                  onClick={handleStructure}
                                  disabled={!!actionLoading}
                                  className="w-full"
                                >
                                  {actionLoading === 'structure' ? (
                                    <Loader2 className="size-3.5 animate-spin" />
                                  ) : (
                                    <LayoutTemplate className="size-3.5" />
                                  )}
                                  {t('ai.structure.run')}
                                </Button>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAction(ACTION_IDS.find((a) => a.id === 'toRichText')!)}
                        disabled={!!actionLoading}
                        className={ROW_BTN}
                      >
                        {actionLoading === 'toRichText' ? (
                          <Loader2 size={15} className="shrink-0 animate-spin text-ai" />
                        ) : (
                          <Wand2 size={15} className="shrink-0 text-muted-foreground" />
                        )}
                        <span className="flex-1 truncate">{t('ai.action.toRichText')}</span>
                      </button>
                    )}
                  </AiGroup>

                  <AiGroup
                    id="review"
                    title={t('ai.studySection')}
                    open={openGroups.review}
                    onToggle={() => toggleGroup('review')}
                  >
                    {[
                      {
                        kind: 'flashcards' as const,
                        icon: GraduationCap,
                        label: t('flashcards.toolbarGenerate'),
                      },
                      {
                        kind: 'exercises' as const,
                        icon: PenTool,
                        label: t('richTextEditor.generateExercises'),
                      },
                    ].map(({ kind, icon: Icon, label }) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent('memento-study', { detail: { kind } }),
                          )
                        }
                        className={ROW_BTN}
                      >
                        <Icon size={15} className="shrink-0 text-muted-foreground" />
                        <span className="flex-1 truncate">{label}</span>
                      </button>
                    ))}
                  </AiGroup>

                  <AiGroup
                    id="create"
                    title={t('ai.groupCreate')}
                    open={openGroups.create}
                    onToggle={() => toggleGroup('create')}
                  >
                    <button
                      type="button"
                      onClick={() => setShowSlidesDialog(true)}
                      disabled={!!generateLoading}
                      aria-haspopup="dialog"
                      title={t('ai.generate.slidesHint')}
                      className={ROW_BTN}
                    >
                      {generateLoading === 'slides' ? (
                        <Loader2 size={15} className="shrink-0 animate-spin text-ai" />
                      ) : (
                        <Layout size={15} className="shrink-0 text-muted-foreground" />
                      )}
                      <span className="flex-1 truncate">{t('ai.generate.slides')}</span>
                    </button>
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowDiagramOptions((v) => !v)}
                        disabled={!!generateLoading}
                        aria-expanded={showDiagramOptions}
                        title={t('ai.generate.diagramReadyHint')}
                        className={cn(ROW_BTN, showDiagramOptions && 'bg-accent')}
                      >
                        {generateLoading === 'diagram' ? (
                          <Loader2 size={15} className="shrink-0 animate-spin text-ai" />
                        ) : (
                          <Workflow size={15} className="shrink-0 text-muted-foreground" />
                        )}
                        <span className="flex-1 truncate">{t('ai.generate.diagram')}</span>
                        <ChevronRight
                          size={14}
                          className={cn(
                            'shrink-0 text-faint-foreground transition-transform duration-150 rtl:rotate-180',
                            showDiagramOptions && 'rotate-90 rtl:rotate-90',
                          )}
                        />
                      </button>
                      {showDiagramOptions && (
                        <div
                          data-ai-section="diagram"
                          className="ms-6 mt-1 mb-2 space-y-3 border-s border-border ps-3"
                        >
                          <div className="grid grid-cols-1 gap-2">
                            <label className="space-y-1">
                              <span className={SECTION_TITLE}>{t('ai.generate.diagramType')}</span>
                              <select
                                value={diagramType}
                                onChange={(e) => setDiagramType(e.target.value)}
                                className={SLIDE_SELECT}
                              >
                                <option value="auto">{t('ai.generate.typeAuto')}</option>
                                <option value="flowchart">{t('ai.generate.typeFlowchart')}</option>
                                <option value="mind_map">{t('ai.generate.typeMindMap')}</option>
                                <option value="timeline">{t('ai.generate.typeTimeline')}</option>
                                <option value="org_chart">{t('ai.generate.typeOrgChart')}</option>
                                <option value="architecture">
                                  {t('ai.generate.typeArchitecture')}
                                </option>
                                <option value="process_map">
                                  {t('ai.generate.typeProcessMap')}
                                </option>
                              </select>
                            </label>
                            <label className="space-y-1">
                              <span className={SECTION_TITLE}>{t('ai.generate.style')}</span>
                              <select
                                value={diagramStyle}
                                onChange={(e) => setDiagramStyle(e.target.value)}
                                className={SLIDE_SELECT}
                              >
                                <option value="sketchy">{t('ai.generate.styleSketchy')}</option>
                                <option value="soft">{t('ai.generate.styleSoft')}</option>
                                <option value="minimal">{t('ai.generate.styleMinimal')}</option>
                                <option value="professional">
                                  {t('ai.generate.styleProfessional')}
                                </option>
                                <option value="draft">{t('ai.generate.styleDraft')}</option>
                                <option value="polished">{t('ai.generate.stylePolished')}</option>
                                <option value="handwritten">
                                  {t('ai.generate.styleHandwritten')}
                                </option>
                              </select>
                            </label>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleGenerate('diagram')}
                            disabled={!!generateLoading}
                            className="w-full"
                          >
                            {generateLoading === 'diagram' ? (
                              <>
                                <Loader2 className="size-3.5 animate-spin" /> {t('ai.generating')}
                              </>
                            ) : (
                              <>
                                <Workflow className="size-3.5" /> {t('ai.generate.diagramButton')}
                              </>
                            )}
                          </Button>
                        </div>
                      )}
                    </div>
                  </AiGroup>
                </div>

                {generateLoading === 'slides' && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{t('ai.generate.slidesProgress')}</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(generateProgress)}%
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-ai transition-[width] duration-300 ease-out motion-reduce:transition-none"
                        style={{ width: `${generateProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {generateResult?.type === 'slides' && generateResult.canvasId && (
                  <div className="space-y-2.5 rounded-xl border border-border bg-card p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[13px] font-medium text-success">
                        <Check size={14} /> {t('ai.presentationReadyBadge')}
                      </span>
                      <Button
                        asChild
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground"
                      >
                        <a
                          href={`/lab?id=${generateResult.canvasId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={t('ai.openInLabTitle')}
                          aria-label={t('ai.openInLabTitle')}
                        >
                          <ExternalLink className="size-3.5" />
                        </a>
                      </Button>
                    </div>
                    <Button asChild size="sm" className="w-full">
                      <a
                        href={`/lab?id=${generateResult.canvasId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Presentation className="size-3.5" />
                        {t('ai.viewSlidesButton')}
                      </a>
                    </Button>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t('slides.notesHint')}
                    </p>
                    {!!generateResult.fixes?.length && (
                      <div className="space-y-1 border-t border-border pt-2">
                        <p className="text-xs font-medium text-foreground">
                          {t('slides.fixes.title')}
                        </p>
                        <ul className="list-disc space-y-0.5 ps-4 text-xs text-muted-foreground">
                          {generateResult.fixes.map((f) => (
                            <li key={f.key}>{t(f.key, { count: f.count })}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {generateResult?.type === 'diagram' && generateResult.canvasId && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
                    <span className="flex items-center gap-1.5 text-[13px] font-medium text-success">
                      <Check size={14} /> {t('ai.generate.diagramReady')}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        asChild
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground"
                      >
                        <a
                          href={`/lab?id=${generateResult.canvasId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={t('ai.generate.openInExcalidraw')}
                          aria-label={t('ai.generate.openInExcalidraw')}
                        >
                          <ExternalLink className="size-3.5" />
                        </a>
                      </Button>
                      <Button
                        size="icon-sm"
                        onClick={() => handleEmbedDiagramInNote(generateResult.canvasId!)}
                        disabled={diagramEmbedLoading}
                        title={t('ai.generate.insertDiagramInNote')}
                        aria-label={t('ai.generate.insertDiagramInNote')}
                      >
                        {diagramEmbedLoading ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <ImagePlus className="size-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                )}

                <Dialog open={showSlidesDialog} onOpenChange={setShowSlidesDialog}>
                  <DialogContent className="sm:max-w-md" data-ai-section="slides">
                    <DialogHeader>
                      <DialogTitle>{t('ai.generate.slides')}</DialogTitle>
                      <DialogDescription>{t('ai.generate.slidesHint')}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className={SECTION_TITLE}>{t('ai.generate.purpose')}</span>
                          <select
                            value={slidePurpose}
                            onChange={(e) => setSlidePurpose(e.target.value)}
                            className={SLIDE_SELECT}
                          >
                            {SLIDE_PURPOSES.map((p) => (
                              <option key={p.value} value={p.value}>
                                {t(p.key)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className={SECTION_TITLE}>{t('ai.generate.audience')}</span>
                          <select
                            value={slideAudience}
                            onChange={(e) => setSlideAudience(e.target.value)}
                            className={SLIDE_SELECT}
                          >
                            {SLIDE_AUDIENCES.map((a) => (
                              <option key={a.value} value={a.value}>
                                {t(a.key)}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <label className="block space-y-1">
                        <span className={SECTION_TITLE}>{t('ai.generate.slideCount')}</span>
                        <select
                          value={slideCount}
                          onChange={(e) => setSlideCount(e.target.value)}
                          className={SLIDE_SELECT}
                        >
                          <option value="auto">{t('ai.generate.slideCountAuto')}</option>
                          {[4, 6, 8, 10, 12].map((n) => (
                            <option key={n} value={String(n)}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="space-y-1">
                        <span className={SECTION_TITLE}>{t('ai.generate.theme')}</span>
                        <div
                          className="flex flex-wrap gap-1.5"
                          role="radiogroup"
                          aria-label={t('ai.generate.theme')}
                        >
                          {(['auto', ...SLIDE_THEME_IDS] as const).map((id) => {
                            const theme = id === 'auto' ? null : SLIDE_THEMES[id]
                            const selected = slideTheme === id
                            return (
                              <button
                                key={id}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                onClick={() => setSlideTheme(id)}
                                title={
                                  theme
                                    ? theme.hint[language === 'fr' ? 'fr' : 'en']
                                    : t('ai.generate.themeAutoHint')
                                }
                                className={cn(
                                  'flex h-8 items-center gap-1.5 rounded-md border ps-1 pe-2 text-xs transition-colors duration-150',
                                  selected
                                    ? 'border-foreground/40 bg-accent text-foreground'
                                    : 'border-border text-muted-foreground hover:text-foreground',
                                )}
                              >
                                {/* Theme swatches show the slide theme's own colours (data, not UI chrome). */}
                                <span
                                  className="flex size-5 items-end rounded-[4px] border border-border p-[2px]"
                                  style={{
                                    background: theme
                                      ? theme.bg
                                      : 'conic-gradient(#FAF8F3 0 25%, #16181D 0 50%, #F6F8FB 0 75%, #112019 0)',
                                  }}
                                  aria-hidden
                                >
                                  {theme && (
                                    <span
                                      className="h-1 w-full rounded-sm"
                                      style={{ background: theme.accent }}
                                    />
                                  )}
                                </span>
                                {theme
                                  ? theme.label[language === 'fr' ? 'fr' : 'en']
                                  : t('ai.generate.themeAutoShort')}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="ghost" onClick={() => setShowSlidesDialog(false)}>
                        {t('ai.cancel')}
                      </Button>
                      <Button
                        variant="ink"
                        onClick={() => {
                          setShowSlidesDialog(false)
                          void handleGenerate('slides')
                        }}
                        disabled={!!generateLoading}
                      >
                        <Presentation className="size-3.5" /> {t('ai.generate.slidesButton')}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                {/* ── Personas IA ── */}
                <section className="border-t border-border pt-4">
                  <PersonasPanel noteTitle={noteTitle} noteContent={noteContent} />
                </section>
              </motion.div>
            )}

            {activeTab === 'resource' && (
              <motion.div
                key="resource"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex flex-col flex-1 h-full min-h-0 overflow-y-auto px-3 pb-6 pt-1 space-y-4 custom-scrollbar"
              >
                <label className="block space-y-1">
                  <span className={SECTION_TITLE}>{t('ai.resource.urlLabel')}</span>
                  <span className="relative block">
                    <input
                      type="url"
                      placeholder="https://..."
                      className={cn(FIELD, 'pe-9')}
                      value={resourceUrl}
                      onChange={(e) => setResourceUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void handleScrapeUrl()
                        }
                      }}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => void handleScrapeUrl()}
                      disabled={!resourceUrl.trim() || resourceScraping}
                      title={t('ai.resource.loadUrl')}
                      aria-label={t('ai.resource.loadUrl')}
                      className="absolute end-1.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                    >
                      {resourceScraping ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Globe className="size-3.5" />
                      )}
                    </Button>
                  </span>
                </label>
                <label className="block space-y-1">
                  <span className={SECTION_TITLE}>{t('ai.resource.resourceText')}</span>
                  <textarea
                    rows={9}
                    placeholder={t('ai.resource.resourcePlaceholder')}
                    className={cn(FIELD, 'resize-none leading-relaxed')}
                    value={resourceText}
                    onChange={(e) => setResourceText(e.target.value)}
                  />
                </label>
                <div className="space-y-1.5">
                  <span className={SECTION_TITLE}>{t('ai.resource.integrationMode')}</span>
                  <div
                    role="radiogroup"
                    aria-label={t('ai.resource.integrationMode')}
                    className="space-y-0.5"
                  >
                    {[
                      {
                        id: 'replace',
                        label: t('ai.resource.modeReplace'),
                        sub: t('ai.resource.modeReplaceDesc'),
                      },
                      {
                        id: 'complete',
                        label: t('ai.resource.modeComplete'),
                        sub: t('ai.resource.modeCompleteDesc'),
                      },
                      {
                        id: 'merge',
                        label: t('ai.resource.modeMerge'),
                        sub: t('ai.resource.modeMergeDesc'),
                      },
                    ].map((mode) => {
                      const selected = resourceMode === mode.id
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setResourceMode(mode.id as any)}
                          className={cn(
                            'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-start transition-colors duration-150 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            selected && 'bg-accent',
                          )}
                        >
                          <span
                            className={cn(
                              'mt-1 flex size-3.5 shrink-0 items-center justify-center rounded-full border',
                              selected ? 'border-primary' : 'border-border',
                            )}
                            aria-hidden
                          >
                            {selected && <span className="size-1.5 rounded-full bg-primary" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13px] text-foreground">{mode.label}</span>
                            <span className="block text-xs leading-snug text-muted-foreground">
                              {mode.sub}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={handleResourcePreview}
                  disabled={resourceEnriching || resourceScraping || !resourceText.trim()}
                  className="w-full"
                >
                  {resourceEnriching || resourceScraping ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="size-3.5" />
                  )}
                  {t('ai.resource.generatePreview')}
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </>
  )

  if (embedded) {
    return (
      <div className={cn('flex flex-col flex-1 min-h-0 h-full bg-background', className)}>
        {body}
      </div>
    )
  }

  return (
    <>
      {expanded && (
        <div
          className="fixed inset-0 z-[199] bg-foreground/30"
          onClick={() => setExpanded(false)}
        />
      )}
      <aside
        className={cn(
          'flex flex-col overflow-hidden border-s border-border bg-background z-10',
          expanded
            ? 'fixed end-0 top-0 h-screen w-[640px] max-w-full z-[200] shadow-[0_8px_32px_rgb(0_0_0/0.12)]'
            : 'self-stretch h-full w-[360px]',
          !expanded && className,
        )}
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
          <Sparkles size={16} className="shrink-0 text-ai" aria-hidden />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[13px] font-medium text-foreground">
              {t('ai.assistantTitle')}
            </h3>
            <p className="truncate text-xs text-muted-foreground">
              {noteTitle || t('ai.currentNote')}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setExpanded((e) => !e)}
            className="text-muted-foreground"
            title={expanded ? t('ai.shrinkPanel') : t('ai.expandPanel')}
            aria-label={expanded ? t('ai.shrinkPanel') : t('ai.expandPanel')}
          >
            {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            className="text-muted-foreground"
            title={t('general.close')}
            aria-label={t('general.close')}
          >
            <X className="size-4" />
          </Button>
        </div>
        {body}
      </aside>
    </>
  )
}
