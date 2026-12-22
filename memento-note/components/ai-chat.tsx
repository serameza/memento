'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport } from 'ai'
import type { UIMessage } from 'ai'
import { cn } from '@/lib/utils'
import {
  X,
  Sparkles,
  History,
  Send,
  Globe,
  Loader2,
  Square,
  Plus,
  MessageSquare,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
} from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { MarkdownContent } from '@/components/markdown-content'
import { useWebSearchAvailable } from '@/hooks/use-web-search-available'
import { useNotebooks } from '@/context/notebooks-context'
import { HierarchicalNotebookSelector } from '@/components/hierarchical-notebook-selector'
import { toast } from 'sonner'
import { createConversation } from '@/app/actions/chat-actions'
import { motion, AnimatePresence } from 'motion/react'
import {
  markAssistantMounted,
  OPEN_ASSISTANT_EVENT,
  type OpenAssistantDetail,
} from '@/lib/ai/assistant-availability'
import { Button } from '@/components/ui/button'
import { getNotebookHue } from '@/lib/theme/notebook-colors'
import { useAiConsent } from '@/components/legal/ai-consent-provider'

function getTextContent(msg: UIMessage): string {
  if (msg.parts && Array.isArray(msg.parts)) {
    return msg.parts
      .filter((p: any) => p.type === 'text' && typeof p.text === 'string')
      .map((p: any) => p.text)
      .join('')
  }
  if (typeof (msg as any).content === 'string') return (msg as any).content
  return ''
}

type AITab = 'discussion' | 'history'

// On phones the floating trigger is hidden (the bottom bar already has the "+" button);
// the assistant opens from the ⌘K palette instead.
// `opening`: the request that loaded this component (ai-chat-layout-bridge.tsx); it starts open.
export function AIChat({
  showFloatingTrigger = true,
  opening,
}: { showFloatingTrigger?: boolean; opening?: OpenAssistantDetail } = {}) {
  const { t, language } = useLanguage()
  const webSearchAvailable = useWebSearchAvailable()
  const { notebooks } = useNotebooks()
  const { requestAiConsent } = useAiConsent()

  const [isOpen, setIsOpen] = useState(opening !== undefined)
  const [isExpanded, setIsExpanded] = useState(false)
  const [aiTab, setAiTab] = useState<AITab>('discussion')
  const [webSearch, setWebSearch] = useState(false)
  const [chatScope, setChatScope] = useState<'all' | string>('all')
  const [input, setInput] = useState(opening?.prompt ?? '')
  const [conversationId, setConversationId] = useState<string | undefined>()
  const [isContextualAIVisible, setIsContextualAIVisible] = useState(false)
  const [isNoteEditorOpen, setIsNoteEditorOpen] = useState(false)
  const [tone, setTone] = useState<'professional' | 'creative' | 'academic' | 'casual'>(
    'professional',
  )
  // Scope and tone stay folded behind "Settings": the question comes first.
  const [settingsOpen, setSettingsOpen] = useState(false)

  const [history, setHistory] = useState<any[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const transport = useRef(new DefaultChatTransport({ api: '/api/chat' })).current

  const { messages, setMessages, sendMessage, status, stop } = useChat({
    transport,
    onError: (error) => {
      console.error('Chat error:', error)
      toast.error(t('chat.assistantError'))
    },
  })

  const isLoading = status === 'submitted' || status === 'streaming'

  const handleSend = async () => {
    const text = input.trim()
    if (!text || isLoading) return
    // Nothing is sent to the AI service without the user's agreement (asked in place).
    if (!(await requestAiConsent())) return
    setInput('')
    let convId = conversationId
    if (!convId) {
      try {
        const result = await createConversation(text, chatScope !== 'all' ? chatScope : undefined)
        convId = result.id
        setConversationId(convId)
      } catch {
        toast.error(t('chat.createError'))
        return
      }
    }
    try {
      await sendMessage(
        { text },
        {
          body: {
            chatScope,
            notebookId: chatScope !== 'all' ? chatScope : undefined,
            webSearch: webSearch && webSearchAvailable,
            conversationId: convId,
            language,
            tone,
          },
        },
      )
    } catch (error) {
      console.error('Chat send error:', error)
      toast.error(t('chat.assistantError'))
    }
  }

  const fetchHistory = async () => {
    setHistoryLoading(true)
    try {
      const res = await fetch('/api/chat/history')
      if (res.ok) setHistory(await res.json())
    } catch (e) {
      console.error(e)
    }
    setHistoryLoading(false)
  }

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages])

  useEffect(() => markAssistantMounted(), [])
  // Mounted open: same focus as an assistant opened by its event.
  useEffect(() => {
    composerRef.current?.focus()
  }, [])

  const handleToggle = useCallback(() => setIsOpen((v) => !v), [])
  // Open (never toggle closed), optionally with a question pre-filled: nothing is sent until the user clicks.
  const handleOpen = useCallback((e: Event) => {
    const prompt = (e as CustomEvent<OpenAssistantDetail>).detail?.prompt
    setIsOpen(true)
    setAiTab('discussion')
    if (prompt) setInput(prompt)
    window.setTimeout(() => composerRef.current?.focus(), 60)
  }, [])
  // ⌘J / Ctrl J opens or closes the assistant from anywhere in the app.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        setIsOpen((v) => {
          if (!v) window.setTimeout(() => composerRef.current?.focus(), 60)
          return !v
        })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    window.addEventListener(OPEN_ASSISTANT_EVENT, handleOpen)
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, handleOpen)
  }, [handleOpen])
  const handleVisibility = useCallback((e: any) => setIsContextualAIVisible(e.detail), [])
  const handleNoteEditorPresence = useCallback((e: any) => setIsNoteEditorOpen(e.detail), [])
  useEffect(() => {
    window.addEventListener('toggle-ai-chat', handleToggle)
    window.addEventListener('contextual-ai-visibility', handleVisibility)
    window.addEventListener('note-editor-presence', handleNoteEditorPresence)
    return () => {
      window.removeEventListener('toggle-ai-chat', handleToggle)
      window.removeEventListener('contextual-ai-visibility', handleVisibility)
      window.removeEventListener('note-editor-presence', handleNoteEditorPresence)
    }
  }, [handleToggle, handleVisibility, handleNoteEditorPresence])

  // Floating trigger when closed (the layout mounts it with showFloatingTrigger={false}:
  // the assistant opens from the ⌘K palette and the 'toggle-ai-chat' event).
  if (!isOpen) {
    if (!showFloatingTrigger || isContextualAIVisible || isNoteEditorOpen) return null
    return (
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setIsOpen(true)}
        className="hidden md:inline-flex fixed bottom-4 end-4 z-40 border border-border bg-popover text-ai"
        title={t('ai.openGlobalAssistant')}
        aria-label={t('ai.openGlobalAssistant')}
      >
        <Sparkles className="size-4" />
      </Button>
    )
  }

  const tabLabels: Record<AITab, string> = {
    discussion: t('ai.chatTab'),
    history: t('ai.historyTab'),
  }
  const suggestions = [
    t('assistant.suggestionPromised'),
    t('assistant.suggestionClient'),
    t('assistant.suggestionDecisions'),
  ]
  const scopeNotebook = chatScope !== 'all' ? notebooks.find((nb) => nb.id === chatScope) : null

  return (
    <motion.aside
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 12 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      aria-label={t('assistant.title')}
      className={cn(
        // Phones: full width above the bottom bar. Larger screens: a tall panel on the end side,
        // aligned with the canvas margins.
        'fixed bottom-20 start-2 end-2 top-14 z-50 flex flex-col overflow-hidden md:bottom-2 md:start-auto md:end-2 md:top-2',
        'rounded-2xl border border-border bg-card text-card-foreground shadow-[0_24px_60px_-28px_rgb(36_30_24/0.35),0_2px_6px_rgb(36_30_24/0.05)]',
        'transition-[width] duration-150 ease-out motion-reduce:transition-none',
        isExpanded ? 'md:w-[min(820px,calc(100vw-2rem))]' : 'md:w-[420px]',
      )}
    >
      <div className="flex h-full min-h-0 flex-col">
        {/* Header */}
        <div className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-4">
          <span
            className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ai-soft text-ai"
            aria-hidden
          >
            <Sparkles size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-serif text-[22px] font-normal leading-tight tracking-[-0.01em] text-foreground">
              {t('assistant.title')}
            </h3>
            <p className="truncate text-xs text-muted-foreground">{t('assistant.subtitle')}</p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setIsExpanded((e) => !e)}
              className="hidden text-muted-foreground md:inline-flex"
              title={isExpanded ? t('ai.shrinkPanel') : t('ai.expandPanel')}
              aria-label={isExpanded ? t('ai.shrinkPanel') : t('ai.expandPanel')}
            >
              {isExpanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setMessages([])
                setConversationId(undefined)
                setAiTab('discussion')
              }}
              className="text-muted-foreground"
              title={t('ai.newDiscussion')}
              aria-label={t('ai.newDiscussion')}
            >
              <Plus className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setIsOpen(false)}
              className="text-muted-foreground"
              title={t('general.close')}
              aria-label={t('general.close')}
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>

        {/* Tabs — segmented control */}
        <div className="shrink-0 px-5 pb-3">
          <div
            role="radiogroup"
            aria-label={t('assistant.title')}
            className="flex rounded-[10px] bg-muted p-[3px]"
          >
            {(['discussion', 'history'] as AITab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                role="radio"
                aria-checked={aiTab === tab}
                onClick={() => {
                  setAiTab(tab)
                  if (tab === 'history') fetchHistory()
                }}
                className={cn(
                  'flex h-7 flex-1 items-center justify-center gap-1.5 rounded-[7px] px-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  aiTab === tab
                    ? 'bg-card font-medium text-foreground shadow-[0_1px_2px_rgb(36_30_24/0.08)]'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab === 'discussion' ? (
                  <MessageSquare size={14} aria-hidden />
                ) : (
                  <History size={14} aria-hidden />
                )}
                {tabLabels[tab]}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto border-t border-border bg-surface-subtle/60 px-5 py-4">
          <AnimatePresence mode="wait">
            {aiTab === 'discussion' && (
              <motion.div
                key="discussion"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="space-y-5"
              >
                {/* Empty state: questions to start with — they fill the field, nothing is sent */}
                {messages.length === 0 && (
                  <div className="space-y-3 pt-2">
                    <p className="font-serif text-[22px] leading-snug text-foreground">
                      {t('assistant.emptyTitle')}
                    </p>
                    <div className="flex flex-col gap-2">
                      {suggestions.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => {
                            setInput(q)
                            composerRef.current?.focus()
                          }}
                          className="flex min-h-11 items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2 text-start text-[13px] text-foreground transition-colors duration-150 hover:border-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="text-ai" aria-hidden>
                            →
                          </span>
                          <span>{q}</span>
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">{t('assistant.nothingSent')}</p>
                  </div>
                )}

                {messages.map((msg: UIMessage) => {
                  const text = getTextContent(msg)
                  if (msg.role === 'assistant' && !text) return null
                  return msg.role === 'user' ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-ee-md bg-foreground px-3.5 py-2.5 text-[14px] leading-relaxed text-background">
                        <p className="whitespace-pre-wrap" dir="auto">
                          {text}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div key={msg.id} className="space-y-1.5">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-ai">
                        <Sparkles size={12} aria-hidden />
                        Memento
                      </span>
                      <div className="min-w-0 rounded-2xl rounded-ss-md border border-border bg-card px-3.5 py-3 text-[14px] leading-relaxed text-body-ink">
                        <MarkdownContent content={text} />
                      </div>
                    </div>
                  )
                })}

                {isLoading && (
                  <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                    <Loader2 className="size-4 animate-spin text-ai" aria-hidden />
                    {t('assistant.thinking')}
                  </div>
                )}
                <div ref={messagesEndRef} />
              </motion.div>
            )}

            {aiTab === 'history' && (
              <motion.div
                key="history"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                {historyLoading ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="size-5 animate-spin text-muted-foreground" />
                  </div>
                ) : history.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-12">
                    <History size={16} className="text-faint-foreground" aria-hidden />
                    <p className="text-[13px] text-muted-foreground">{t('ai.noHistory')}</p>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-border bg-card">
                    {history.map((conv: any) => (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => {
                          setConversationId(conv.id)
                          setMessages(conv.messages || [])
                          setAiTab('discussion')
                        }}
                        className="flex w-full items-center gap-3 border-b border-border px-3.5 py-2.5 text-start transition-colors duration-150 last:border-b-0 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        <span className="min-w-0 flex-1">
                          <span
                            className="block truncate font-serif text-[16px] text-foreground"
                            dir="auto"
                          >
                            {conv.title || conv.id}
                          </span>
                          <span className="block font-mono text-xs tabular-nums text-muted-foreground">
                            {new Date(conv.createdAt).toLocaleDateString(language)}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Composer — only on discussion tab */}
        {aiTab === 'discussion' && (
          <div className="shrink-0 border-t border-border bg-card p-4">
            {settingsOpen && (
              <div
                id="assistant-settings"
                className="mb-3 space-y-3 rounded-xl border border-border bg-surface-subtle p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t('assistant.lookIn')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setChatScope('all')}
                    aria-pressed={chatScope === 'all'}
                    className={cn(
                      'h-7 rounded-full px-3 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      chatScope === 'all'
                        ? 'bg-foreground text-background'
                        : 'border border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {t('ai.allMyNotes')}
                  </button>
                  {scopeNotebook && (
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-foreground px-3 text-[13px] text-background">
                      <span
                        aria-hidden
                        className="size-2 rounded-[3px]"
                        style={{ background: getNotebookHue(scopeNotebook).solid }}
                      />
                      <span className="max-w-[160px] truncate" dir="auto">
                        {scopeNotebook.name}
                      </span>
                    </span>
                  )}
                </div>
                <HierarchicalNotebookSelector
                  notebooks={notebooks.filter((nb) => !nb.trashedAt)}
                  selectedId={chatScope !== 'all' ? chatScope : null}
                  onSelect={(id) => setChatScope(id)}
                  placeholder={t('ai.chatNotebookSelectPlaceholder')}
                  className="w-full"
                  size="sm"
                  dropUp
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t('ai.writingTone')}
                  </span>
                  <div
                    className="flex flex-wrap items-center gap-1"
                    role="radiogroup"
                    aria-label={t('ai.writingTone')}
                  >
                    {(['professional', 'creative', 'academic', 'casual'] as const).map((t_) => (
                      <button
                        key={t_}
                        type="button"
                        role="radio"
                        aria-checked={tone === t_}
                        onClick={() => setTone(t_)}
                        className={cn(
                          'h-7 rounded-full px-2.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          tone === t_
                            ? 'bg-accent font-medium text-foreground'
                            : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                        )}
                      >
                        {t(`ai.tones.${t_}`)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div className="rounded-2xl border border-border bg-background transition-shadow duration-150 focus-within:border-input/60 focus-within:ring-[3px] focus-within:ring-ring/15">
              <textarea
                ref={composerRef}
                rows={2}
                placeholder={t('assistant.placeholder')}
                aria-label={t('assistant.placeholder')}
                className="block max-h-48 w-full resize-none bg-transparent px-3.5 pt-3 text-[14px] leading-relaxed text-foreground outline-none [field-sizing:content] placeholder:text-muted-foreground"
                value={input}
                dir="auto"
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSend()
                  }
                }}
                disabled={isLoading}
              />
              <div className="flex items-center justify-between gap-2 px-2 pb-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSettingsOpen((v) => !v)}
                  aria-expanded={settingsOpen}
                  aria-controls="assistant-settings"
                  className={cn(
                    'rounded-full text-muted-foreground',
                    (settingsOpen || chatScope !== 'all' || tone !== 'professional') &&
                      'bg-accent text-foreground',
                  )}
                >
                  <SlidersHorizontal className="size-4" aria-hidden />
                  <span className="text-xs">{t('assistant.settings')}</span>
                </Button>
                {isLoading ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => stop()}
                    className="rounded-full text-destructive hover:text-destructive"
                  >
                    <Square className="size-3.5" />
                    {t('noteInspector.chat.stop')}
                  </Button>
                ) : (
                  <Button variant="ai" size="sm" onClick={handleSend} disabled={!input.trim()}>
                    <Send className="size-3.5" />
                    {t('general.send')}
                  </Button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => webSearchAvailable && setWebSearch(!webSearch)}
              aria-pressed={webSearch}
              disabled={!webSearchAvailable}
              title={webSearchAvailable ? undefined : t('ai.webSearchNotConfigured')}
              className={cn(
                'mt-2 inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-xs text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
                webSearch && 'bg-ai-soft text-ai hover:bg-ai-soft hover:text-ai',
              )}
            >
              <Globe className="size-3.5" aria-hidden />
              <span>{t('assistant.webSearch')}</span>
            </button>
            <p className="mt-1.5 px-1 text-xs text-muted-foreground">{t('assistant.enterHint')}</p>
          </div>
        )}
      </div>
    </motion.aside>
  )
}
