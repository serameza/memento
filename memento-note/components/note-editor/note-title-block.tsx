'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { useNoteEditorContext } from './note-editor-context'
import { TitleSuggestions } from '@/components/title-suggestions'
import { Loader2, Sparkles } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { resolveTitleDirection, resolveTitleLang } from '@/lib/clip/rtl-content'
import type { TitleSuggestion } from '@/hooks/use-title-suggestions'
import {
  countPlainWords,
  MIN_WORDS_FOR_TITLE_SUGGESTION,
  stripHtmlToPlainText,
} from '@/lib/text/plain-text'
import { isAIFeatureEnabled } from '@/app/actions/ai-settings'

function autosizeTitle(el: HTMLTextAreaElement | null) {
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

export function NoteTitleBlock() {
  const { note, state, actions, readOnly, fullPage, richTextEditorRef, textareaRef } =
    useNoteEditorContext()
  const { t } = useLanguage()
  const { requestSuggestions } = useAiConsent()
  const titleRef = useRef<HTMLTextAreaElement>(null)
  // Suggestions fetched on an explicit click: the title only changes when the user picks one.
  const [titleChoices, setTitleChoices] = useState<TitleSuggestion[]>([])
  const [isFetchingTitles, setIsFetchingTitles] = useState(false)
  const suggestTooltip = t('ai.generateTitlesTooltip')

  const getLiveContentForTitles = (): string => {
    let body = state.content
    if (!state.isMarkdown) {
      const editor = richTextEditorRef.current?.getEditor()
      if (editor && !editor.isDestroyed) body = editor.getHTML()
    }
    return [
      stripHtmlToPlainText(body),
      ...state.links.map((l) => `${l.title || ''} ${l.description || ''}`),
    ]
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  const handleSuggestTitles = async () => {
    if (isFetchingTitles) return
    const plain = getLiveContentForTitles()
    const wordCount = countPlainWords(plain)
    if (wordCount < MIN_WORDS_FOR_TITLE_SUGGESTION) {
      toast.error(t('ai.titleGenerationMinWords', { count: wordCount }))
      return
    }
    const consented = await requestSuggestions()
    if (!consented) return
    setIsFetchingTitles(true)
    setTitleChoices([])
    try {
      const res = await fetch('/api/ai/title-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: plain.substring(0, 8000) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.errorKey ? t(data.errorKey) : t('ai.titleGenerationError'))
        return
      }
      const suggestions: TitleSuggestion[] = Array.isArray(data.suggestions) ? data.suggestions : []
      if (suggestions.length > 0) {
        setTitleChoices(suggestions)
        return
      }
      // The route answers an empty list (no error) when title suggestions are disabled in settings.
      const enabled = await isAIFeatureEnabled('titleSuggestions').catch(() => true)
      if (!enabled) toast.info(t('ai.titleSuggestionsDisabled'))
      else toast.error(t('ai.titleGenerationFailed'))
    } catch {
      toast.error(t('ai.networkErrorShort'))
    } finally {
      setIsFetchingTitles(false)
    }
  }

  const titleChoicesList =
    titleChoices.length > 0 && !readOnly ? (
      <TitleSuggestions
        suggestions={titleChoices}
        onSelect={(s: string) => {
          actions.setTitle(s)
          actions.setDismissedTitleSuggestions(true)
          setTitleChoices([])
          toast.success(t('ai.titleApplied'))
        }}
        onDismiss={() => setTitleChoices([])}
      />
    ) : null

  const titleDir = resolveTitleDirection(state.title || '', note.sourceUrl)
  const titleLang = resolveTitleLang(state.title || '', note.sourceUrl)
  const titleIsRtl = titleDir === 'rtl'

  useLayoutEffect(() => {
    autosizeTitle(titleRef.current)
  }, [state.title, fullPage])

  // A brand-new (empty) note: start typing the title right away.
  useLayoutEffect(() => {
    if (readOnly || note.title?.trim() || note.content.replace(/<[^>]+>/g, '').trim()) return
    titleRef.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id])

  useLayoutEffect(() => {
    const el = titleRef.current
    if (!el) return
    const onResize = () => autosizeTitle(el)
    window.addEventListener('resize', onResize)
    const parent = el.parentElement
    const ro = typeof ResizeObserver !== 'undefined' && parent ? new ResizeObserver(onResize) : null
    if (ro && parent) ro.observe(parent)
    return () => {
      window.removeEventListener('resize', onResize)
      ro?.disconnect()
    }
  }, [fullPage])

  if (fullPage) {
    // Very long titles step down so they stay a title, not a paragraph.
    const titleLen = (state.title || '').length
    const titleSizeClass =
      titleLen < 90
        ? 'text-[34px] sm:text-[46px] leading-[1.06]'
        : 'text-[28px] sm:text-[34px] leading-[1.12]'

    return (
      <div className="min-w-0 space-y-3">
        {/* Title — auto-resizing textarea, adaptive size */}
        <div className="group relative min-w-0">
          <textarea
            ref={titleRef}
            dir={titleDir}
            lang={titleLang}
            rows={1}
            placeholder={t('notes.titlePlaceholder')}
            aria-label={t('notes.titlePlaceholder')}
            value={state.title}
            onChange={(e) => {
              actions.setTitle(e.target.value)
            }}
            onKeyDown={(e) => {
              // A title is one line: Enter moves on to the body, like in any document editor.
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              const editor = richTextEditorRef.current?.getEditor()
              if (editor && !editor.isDestroyed) {
                // Synchronous focus (commands.focus waits a frame): the next keystroke must land in the body.
                editor.commands.setTextSelection(1)
                editor.view.focus()
              } else textareaRef.current?.focus()
            }}
            onInput={(e) => autosizeTitle(e.currentTarget)}
            disabled={readOnly}
            className={cn(
              'block w-full min-w-0 border-0 bg-transparent px-0 text-foreground outline-none',
              titleIsRtl
                ? 'font-[family-name:var(--font-sans)] font-medium tracking-tight text-right'
                : 'font-serif font-normal tracking-[-0.022em] text-start',
              'break-words [overflow-wrap:anywhere] whitespace-pre-wrap',
              'placeholder:text-faint-foreground resize-none overflow-hidden',
              titleSizeClass,
              !readOnly && (titleIsRtl ? 'ps-12' : 'pe-12'),
            )}
          />
          {/* AI title generation — visible on hover */}
          {!readOnly && (
            <button
              type="button"
              onClick={() => {
                void handleSuggestTitles()
              }}
              disabled={state.isProcessingAI || isFetchingTitles}
              className={cn(
                'absolute top-2 inline-flex size-8 items-center justify-center rounded-md text-faint-foreground opacity-0 transition-[opacity,color,background-color] duration-150 hover:bg-ai-soft hover:text-ai focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 motion-reduce:transition-none',
                titleIsRtl ? 'left-0' : 'right-0',
                (state.isProcessingAI || isFetchingTitles) && 'opacity-100 text-ai',
              )}
              title={suggestTooltip}
              aria-label={suggestTooltip}
            >
              {state.isProcessingAI || isFetchingTitles ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
            </button>
          )}
        </div>

        {/* Suggestions requested with the sparkle button */}
        {titleChoicesList}

        {/* Auto title suggestions */}
        {!titleChoicesList &&
          !state.title &&
          !state.dismissedTitleSuggestions &&
          state.titleSuggestions.length > 0 && (
            <TitleSuggestions
              suggestions={state.titleSuggestions}
              onSelect={(s: string) => {
                actions.setTitle(s)
                actions.setDismissedTitleSuggestions(true)
              }}
              onDismiss={() => actions.setDismissedTitleSuggestions(true)}
            />
          )}
      </div>
    )
  }

  // Dialog mode title block
  return (
    <div className="space-y-2">
      <div className="relative">
        <input
          dir={titleDir}
          lang={titleLang}
          placeholder={t('notes.titlePlaceholder')}
          value={state.title}
          onChange={(e) => actions.setTitle(e.target.value)}
          disabled={readOnly}
          className={cn(
            'w-full text-lg font-semibold border-0 focus-visible:ring-0 px-0 bg-transparent',
            titleIsRtl ? 'text-right font-[family-name:var(--font-sans)] ps-10' : 'text-left pe-10',
            readOnly && 'cursor-default',
          )}
        />
        <button
          type="button"
          onClick={() => {
            void handleSuggestTitles()
          }}
          disabled={isFetchingTitles || readOnly}
          className="absolute right-0 top-1/2 -translate-y-1/2 p-1 hover:bg-ai dark:hover:bg-ai rounded transition-colors"
          title={isFetchingTitles ? t('ai.titleGenerating') : suggestTooltip}
          aria-label={suggestTooltip}
        >
          {isFetchingTitles ? (
            <div className="w-4 h-4 border-2 border-ai border-t-transparent rounded-full animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4 text-ai hover:text-ai" />
          )}
        </button>
      </div>
      {titleChoicesList}
    </div>
  )
}
