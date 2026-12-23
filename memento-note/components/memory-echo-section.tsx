'use client'

import { useState, useEffect, useCallback, useMemo, type ReactNode } from 'react'
import {
  ArrowRight,
  Sparkles,
  Loader2,
  HelpCircle,
  MoreHorizontal,
  Eye,
  Quote,
  Columns2,
  Merge,
} from 'lucide-react'
import { LinkedNotePreviewDialog } from '@/components/linked-note-preview-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import type { BlockSuggestion } from '@/components/block-picker'
import { toast } from 'sonner'
import { useNoteEditorContext } from '@/components/note-editor/note-editor-context'
import { stripHtmlToPlainText } from '@/lib/text/plain-text'
import { detectTextDirection } from '@/lib/clip/rtl-content'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { fetchEchoConnections } from '@/lib/ai/echo-connections-client'
import { GeneratedCover } from '@/components/generated-cover'
import { InspectorSection, INSPECTOR_ROW } from '@/components/note-editor/note-inspector'
import { notebookHueFor } from '@/components/note-editor/notebook-trail'
import { formatNoteCalendarDate, formatNoteListDate } from '@/lib/utils/format-localized-date'

interface ConnectionData {
  noteId: string
  title: string | null
  content: string
  createdAt: Date
  similarity: number
  daysApart: number
  /** Notebook of the related note (null = inbox; absent from older responses). */
  notebookId?: string | null
  /** Its explicit cover image, if any. */
  image?: string | null
}

interface LiveBlockRefHost {
  targetNoteId: string
  targetNoteTitle: string
  notebookName: string
  blockIds: string[]
  createdAt: string
}

interface MemoryEchoSectionProps {
  noteId: string
  /** Render nothing when there is nothing to show (inline use). The inspector shows an empty state. */
  hideWhenEmpty?: boolean
  className?: string
  /** Full-page inspector: the "Memento remembers" card above the list (built from the best connection, no AI call). */
  showRemember?: boolean
  /** Rendered between "Related notes" and "Cited by" (inspector: the follow-up questions). */
  afterRelated?: ReactNode
  onCompareNotes?: (noteIds: string[], meta?: { similarity?: number }) => void
  onMergeNotes?: (noteIds: string[]) => void
}

interface PreviewTarget {
  noteId: string
  title: string | null
  excerpt: string
}

function excerpt(text: string, max = 150): string {
  const plain = stripHtmlToPlainText(text)
  if (plain.length <= max) return plain
  return `${plain.slice(0, max).trim()}…`
}

function isRtlText(text: string): boolean {
  return detectTextDirection(text) === 'rtl'
}

/** Placeholder for user text inside a translated sentence: rendered in its own bidi isolate. */
const ISOLATE = '\u2063'

function withIsolate(template: string, text: string): ReactNode {
  const [before, ...rest] = template.split(ISOLATE)
  if (rest.length === 0) return template
  return (
    <>
      {before}
      <bdi dir="auto">{text}</bdi>
      {rest.join(text)}
    </>
  )
}

/** First image of a related note: its explicit cover, else the first image of its content. */
function connectionImage(conn: ConnectionData): string | null {
  if (conn.image) return conn.image
  const match = /<img[^>]+src=["']([^"']+)["']/i.exec(conn.content || '')
  return match ? match[1] : null
}

function significantWords(text: string): Set<string> {
  return new Set(
    text
      .toLocaleLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 4),
  )
}

/**
 * The passage that "Memento remembers" quotes: a real sentence of the related note, never
 * rewritten. Picks the sentence sharing the most words with the open note (ties: the earliest),
 * clipped at a word boundary when very long.
 */
function pickRememberedPassage(relatedHtml: string, currentText: string, max = 200): string {
  const blocks = (relatedHtml || '')
    .replace(/<\/(p|li|h[1-6]|blockquote|div|tr)>|<br\s*\/?>/gi, '\n')
    .split('\n')
    .map((b) =>
      stripHtmlToPlainText(b)
        // Markdown notes: drop the block markers and emphasis, keep the words as written.
        .replace(/^(?:#{1,6}|>|[-*+]|\d+\.)\s+/, '')
        .replace(/\*\*|__|`/g, ''),
    )
    .filter(Boolean)
  const sentences = blocks
    .flatMap((b) => b.split(/(?<=[.!?…。！？؟])\s+/u))
    .map((x) => x.trim())
    .filter((x) => x.length >= 12)
  if (sentences.length === 0) return ''
  const current = significantWords(currentText)
  let best = sentences[0]
  let bestScore = -1
  for (const sentence of sentences) {
    let score = 0
    for (const w of significantWords(sentence)) if (current.has(w)) score++
    if (score > bestScore) {
      best = sentence
      bestScore = score
    }
  }
  if (best.length <= max) return best
  const cut = best.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:]+$/, '')}…`
}

async function resolveBlockForEmbed(
  sourceNoteId: string,
  hint: string,
): Promise<{ block: BlockSuggestion; mode: 'live' | 'citation' } | null> {
  const params = new URLSearchParams({ noteId: sourceNoteId, hint })
  const res = await fetch(`/api/blocks/resolve?${params}`)
  if (!res.ok) return null
  const data = await res.json()
  if (!data.block) return null
  return { block: data.block as BlockSuggestion, mode: data.mode === 'live' ? 'live' : 'citation' }
}

function dispatchLiveBlockInsert(block: BlockSuggestion) {
  window.dispatchEvent(new CustomEvent('memento-insert-live-block', { detail: { block } }))
}

function dispatchCitationInsert(payload: { noteId: string; noteTitle: string; excerpt: string }) {
  window.dispatchEvent(
    new CustomEvent('memento-insert-citation', { detail: { ...payload, atEnd: true } }),
  )
}

export function MemoryEchoSection({
  noteId,
  hideWhenEmpty = false,
  className,
  showRemember = false,
  afterRelated,
  onCompareNotes,
  onMergeNotes,
}: MemoryEchoSectionProps) {
  const { t, language } = useLanguage()
  const editorCtx = useNoteEditorContext()
  const [connections, setConnections] = useState<ConnectionData[]>([])
  const [retroRefs, setRetroRefs] = useState<LiveBlockRefHost[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [consentRequired, setConsentRequired] = useState(false)
  const [embeddingId, setEmbeddingId] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null)
  const openPreview = (target: PreviewTarget) => {
    setPreviewTarget(target)
  }
  const [reloadKey, setReloadKey] = useState(0)
  const { requestSuggestions, hasSuggestions } = useAiConsent()

  const handleGrantConsent = async () => {
    if (await requestSuggestions()) setReloadKey((k) => k + 1)
  }

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setConsentRequired(false)
    setConnections([])
    setRetroRefs([])

    const load = async () => {
      try {
        const [echo, retroRes] = await Promise.all([
          // Shared with the editor header and the line under the note (one request per note).
          // Without the AI consent nothing is asked: the server would answer 403.
          hasSuggestions
            ? fetchEchoConnections(noteId, { fresh: reloadKey > 0 })
            : Promise.resolve({ status: 'consent' as const }),
          fetch(`/api/notes/${noteId}/live-block-refs`),
        ])

        if (cancelled) return

        if (echo.status === 'consent') {
          setConsentRequired(true)
          setConnections([])
        } else if (echo.status === 'ok') {
          setConnections(echo.connections as ConnectionData[])
        } else {
          setConnections([])
        }

        if (retroRes.ok) {
          const data = await retroRes.json()
          setRetroRefs(data.refs || [])
        } else {
          setRetroRefs([])
        }
      } catch (error) {
        console.error('[MemoryEchoSection] Failed to fetch:', error)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    // Deferred so that opening the note is not blocked
    const timer = window.setTimeout(() => {
      void load()
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [noteId, reloadKey, hasSuggestions])

  const handleEmbed = useCallback(
    async (conn: ConnectionData) => {
      setEmbeddingId(conn.noteId)
      try {
        const hint = (conn.content || '').trim().slice(0, 12000)
        const resolved = await resolveBlockForEmbed(conn.noteId, hint)
        const noteTitle = conn.title || t('memoryEcho.comparison.untitled')

        if (resolved?.mode === 'live' && resolved.block.blockId) {
          const block = resolved.block
          if (noteId) {
            try {
              await fetch('/api/blocks/embed', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  sourceNoteId: block.noteId,
                  blockId: block.blockId,
                  targetNoteId: noteId,
                }),
              })
            } catch {
              // optional enrichment: the card stays as it is
            }
          }
          const insertedLive = editorCtx.richTextEditorRef.current?.insertLiveBlock(block, {
            atEnd: true,
          })
          if (!insertedLive) {
            dispatchLiveBlockInsert(block)
          }
          if (insertedLive || editorCtx.richTextEditorRef.current?.getEditor()) {
            toast.success(t('memoryEcho.editorSection.embedSuccess'))
          } else {
            toast.error(t('memoryEcho.editorSection.embedFailed'))
          }
          return
        }

        const citationText = stripHtmlToPlainText(
          resolved?.block.content || conn.content || hint,
        ).slice(0, 1200)

        if (!citationText.trim()) {
          toast.error(t('memoryEcho.editorSection.embedFailed'))
          return
        }

        const payload = { noteId: conn.noteId, noteTitle, excerpt: citationText }

        if (editorCtx.state.isMarkdown) {
          const quoted = citationText
            .split('\n')
            .map((line) => `> ${line}`)
            .join('\n')
          const mdCitation = isRtlText(citationText)
            ? `\n\n<div dir="rtl" lang="fa">\n\n${quoted}\n\n— [${noteTitle}](/home?openNote=${conn.noteId})\n\n</div>\n`
            : `\n\n${quoted}\n\n— [${noteTitle}](/home?openNote=${conn.noteId})\n`
          editorCtx.actions.setContent(editorCtx.state.content + mdCitation)
          toast.success(t('memoryEcho.editorSection.citationSuccess'))
          return
        }

        const inserted = editorCtx.richTextEditorRef.current?.insertCitation(payload, {
          atEnd: true,
        })
        if (inserted) {
          toast.success(t('memoryEcho.editorSection.citationSuccess'))
          return
        }

        dispatchCitationInsert(payload)
        toast.success(t('memoryEcho.editorSection.citationSuccess'))
      } catch {
        toast.error(t('memoryEcho.editorSection.embedFailed'))
      } finally {
        setEmbeddingId(null)
      }
    },
    [t, noteId, editorCtx],
  )

  const hasConnections = connections.length > 0
  const hasRetro = retroRefs.length > 0
  const notebooks = editorCtx.notebooks
  const currentNotebookId = editorCtx.note.notebookId ?? null
  const currentContent = editorCtx.state.content
  const currentTitle = editorCtx.state.title

  // "Memento remembers": composed from the best connection already loaded — no AI call.
  const remembered = useMemo(() => {
    if (!showRemember || connections.length === 0) return null
    const best = connections.reduce((a, b) => (b.similarity > a.similarity ? b : a))
    const quote = pickRememberedPassage(
      best.content,
      `${currentTitle} ${stripHtmlToPlainText(currentContent)}`,
    )
    if (!quote) return null
    return { conn: best, quote, date: formatNoteCalendarDate(best.createdAt, language) }
  }, [showRemember, connections, currentContent, currentTitle, language])

  if (hideWhenEmpty && !isLoading && !hasConnections && !hasRetro && !consentRequired) {
    return null
  }

  const previewConnection = (conn: ConnectionData) =>
    openPreview({
      noteId: conn.noteId,
      title: conn.title,
      excerpt: excerpt(conn.content, 500),
    })

  const percentFormat = (() => {
    try {
      return new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 })
    } catch {
      return new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 0 })
    }
  })()

  const connectionSubtitle = (conn: ConnectionData) => {
    const parts: string[] = []
    if (conn.notebookId !== undefined) {
      if (conn.notebookId && conn.notebookId === currentNotebookId)
        parts.push(t('noteInspector.sameNotebook'))
      else if (conn.notebookId) {
        const name = notebooks.find((nb) => nb.id === conn.notebookId)?.name
        if (name) parts.push(name)
      } else parts.push(t('sidebar.inbox'))
    }
    const date = formatNoteListDate(conn.createdAt, language)
    if (date) parts.push(date)
    return parts.join(' · ')
  }

  return (
    <div id="memory-echo-section" className={cn('flex flex-col gap-6', className)}>
      {remembered && !isLoading && (
        <section
          aria-labelledby="memento-remembers-heading"
          className="flex flex-col gap-2.5 rounded-[14px] border border-border bg-card p-4"
        >
          <h3
            id="memento-remembers-heading"
            className="flex items-center gap-1.5 text-xs font-medium text-ai"
          >
            <Sparkles className="size-3" aria-hidden />
            {t('noteInspector.rememberTitle')}
          </h3>
          <p className="font-serif text-[18px] leading-[1.4] text-foreground">
            {withIsolate(
              t('noteInspector.rememberQuote', { date: remembered.date, quote: ISOLATE }),
              remembered.quote,
            )}
          </p>
          <button
            type="button"
            onClick={() => previewConnection(remembered.conn)}
            className="inline-flex items-center gap-1 self-start rounded-sm text-start text-[13px] text-ai underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>
              {withIsolate(
                t('noteInspector.rememberOpen', { title: ISOLATE }),
                remembered.conn.title || t('memoryEcho.comparison.untitled'),
              )}
            </span>
            <ArrowRight className="size-3.5 shrink-0 rtl:-scale-x-100" aria-hidden />
          </button>
        </section>
      )}

      <InspectorSection
        title={t('noteInspector.relatedNotes')}
        count={hasConnections ? connections.length : undefined}
        headingId="memory-echo-heading"
        action={
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => setHelpOpen((v) => !v)}
            aria-expanded={helpOpen}
            aria-label={t('memoryEcho.editorSection.helpToggle')}
            title={t('memoryEcho.editorSection.helpToggle')}
          >
            <HelpCircle />
          </Button>
        }
      >
        {helpOpen && (
          <div className="mb-3 space-y-1.5 border-s-2 border-border ps-3 text-xs leading-relaxed text-muted-foreground">
            <p>{t('memoryEcho.editorSection.intro')}</p>
            <p>
              <span className="font-medium text-foreground">
                {t('memoryEcho.editorSection.view')}
              </span>{' '}
              — {t('memoryEcho.editorSection.helpView')}
            </p>
            <p>
              <span className="font-medium text-foreground">
                {t('memoryEcho.editorSection.embedPassage')}
              </span>{' '}
              — {t('memoryEcho.editorSection.helpCite')}
            </p>
            <p>
              <span className="font-medium text-foreground">
                {t('memoryEcho.editorSection.compare')}
              </span>{' '}
              — {t('memoryEcho.editorSection.helpCompare')}
            </p>
            <p>
              <span className="font-medium text-foreground">
                {t('memoryEcho.editorSection.merge')}
              </span>{' '}
              — {t('memoryEcho.editorSection.helpMerge')}
            </p>
          </div>
        )}

        {isLoading && (
          <div
            className="border-b border-border"
            aria-busy="true"
            aria-label={t('memoryEcho.editorSection.loading')}
          >
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center gap-3 border-t border-border py-2.5 motion-safe:animate-pulse"
              >
                <div className="size-10 shrink-0 rounded-lg bg-muted" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-2/3 rounded bg-muted" />
                  <div className="h-2.5 w-1/2 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && consentRequired && (
          <div className="space-y-2">
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t('memoryEcho.editorSection.consentPrompt')}
            </p>
            <Button size="sm" variant="ai" onClick={() => void handleGrantConsent()}>
              <Sparkles className="size-3.5" />
              {t('memoryEcho.editorSection.consentButton')}
            </Button>
          </div>
        )}

        {!isLoading && !consentRequired && !hasConnections && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('noteInspector.noRelatedNotes')}
          </p>
        )}

        {!isLoading && hasConnections && (
          <ul className="border-b border-border">
            {connections.map((conn) => {
              const title = conn.title || t('memoryEcho.comparison.untitled')
              const image = connectionImage(conn)
              const subtitle = connectionSubtitle(conn)
              return (
                <li key={conn.noteId} className="group/item relative">
                  <button
                    type="button"
                    onClick={() => previewConnection(conn)}
                    className={INSPECTOR_ROW}
                    title={t('memoryEcho.editorSection.viewLinkedNote')}
                  >
                    <span
                      className="size-10 shrink-0 overflow-hidden rounded-lg bg-muted"
                      aria-hidden
                    >
                      {image ? (
                        <img src={image} alt="" loading="lazy" className="size-full object-cover" />
                      ) : (
                        <GeneratedCover
                          square
                          seed={conn.noteId}
                          hue={notebookHueFor(notebooks, conn.notebookId)}
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className="block truncate text-sm font-medium text-foreground decoration-border underline-offset-2 group-hover/row:underline"
                        dir="auto"
                      >
                        {title}
                      </span>
                      {subtitle && (
                        <span className="block truncate text-xs text-muted-foreground" dir="auto">
                          {subtitle}
                        </span>
                      )}
                    </span>
                    <span
                      className="shrink-0 pt-0.5 font-mono text-xs tabular-nums text-muted-foreground transition-opacity duration-150 group-hover/item:opacity-0 group-focus-within/item:opacity-0 [@media(hover:none)]:opacity-0"
                      title={t('memoryEcho.editorSection.affinityBadge', {
                        percentage: Math.round(conn.similarity * 100),
                      })}
                    >
                      {percentFormat.format(conn.similarity)}
                    </span>
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="absolute end-0 top-2.5 text-muted-foreground opacity-0 transition-opacity group-hover/item:opacity-100 group-focus-within/item:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
                        aria-label={t('noteInspector.connectionActions', { title })}
                        title={t('noteInspector.connectionActions', { title })}
                      >
                        {embeddingId === conn.noteId ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <MoreHorizontal />
                        )}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={() => previewConnection(conn)}>
                        <Eye />
                        {t('memoryEcho.editorSection.view')}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={embeddingId === conn.noteId}
                        onClick={() => void handleEmbed(conn)}
                      >
                        <Quote />
                        {embeddingId === conn.noteId
                          ? t('memoryEcho.editorSection.embedding')
                          : t('memoryEcho.editorSection.embedPassage')}
                      </DropdownMenuItem>
                      {onCompareNotes && (
                        <DropdownMenuItem
                          onClick={() => {
                            onCompareNotes([noteId, conn.noteId], { similarity: conn.similarity })
                          }}
                        >
                          <Columns2 />
                          {t('memoryEcho.editorSection.compare')}
                        </DropdownMenuItem>
                      )}
                      {onMergeNotes && (
                        <DropdownMenuItem onClick={() => onMergeNotes([noteId, conn.noteId])}>
                          <Merge />
                          {t('memoryEcho.editorSection.merge')}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              )
            })}
          </ul>
        )}
      </InspectorSection>

      {afterRelated}

      {!isLoading && hasRetro && (
        <InspectorSection
          title={t('noteInspector.citedBy')}
          count={retroRefs.length}
          headingId="memory-echo-retro-heading"
        >
          <ul className="border-b border-border">
            {retroRefs.map((ref) => (
              <li key={ref.targetNoteId}>
                <button
                  type="button"
                  onClick={() =>
                    openPreview({
                      noteId: ref.targetNoteId,
                      title: ref.targetNoteTitle,
                      excerpt: '',
                    })
                  }
                  className={INSPECTOR_ROW}
                >
                  <span className="min-w-0 flex-1">
                    <span
                      className="block truncate text-sm text-foreground decoration-border underline-offset-2 group-hover/row:underline"
                      dir="auto"
                    >
                      {ref.targetNoteTitle || t('memoryEcho.comparison.untitled')}
                    </span>
                    {ref.notebookName && (
                      <span className="block truncate text-xs text-muted-foreground" dir="auto">
                        {ref.notebookName}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </InspectorSection>
      )}

      {previewTarget && (
        <LinkedNotePreviewDialog
          isOpen
          onClose={() => setPreviewTarget(null)}
          noteId={previewTarget.noteId}
          initialTitle={previewTarget.title}
          initialExcerpt={previewTarget.excerpt}
          citationLoading={embeddingId === previewTarget.noteId}
          onInsertCitation={() => {
            void handleEmbed({
              noteId: previewTarget.noteId,
              title: previewTarget.title,
              content:
                previewTarget.excerpt ||
                connections.find((c) => c.noteId === previewTarget.noteId)?.content ||
                '',
              createdAt: new Date(),
              similarity:
                connections.find((c) => c.noteId === previewTarget.noteId)?.similarity ?? 0,
              daysApart: 0,
            })
          }}
          onCompare={
            onCompareNotes
              ? () =>
                  onCompareNotes([noteId, previewTarget.noteId], {
                    similarity: connections.find((c) => c.noteId === previewTarget.noteId)
                      ?.similarity,
                  })
              : undefined
          }
          onMerge={onMergeNotes ? () => onMergeNotes([noteId, previewTarget.noteId]) : undefined}
        />
      )}
    </div>
  )
}
