'use client'

import { useState, useEffect, useMemo, useRef, useCallback, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Loader2, RefreshCw, Download } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import type { NotebookSummary } from '@/lib/ai/services'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { aiErrorMessage } from '@/lib/ai/ai-error-message'
import { noteInNotebookPath } from '@/lib/navigation/open-note'
import { cn } from '@/lib/utils'
import {
  buildToc,
  cleanSummaryMarkdown,
  linkCitations,
  remarkSectionIds,
} from '@/lib/ai/notebook-summary-markdown'

/**
 * Last generated summary per notebook, kept for the browser session so reopening the
 * dialog shows it instantly without calling the AI again.
 */
const summaryCache = new Map<string, NotebookSummary>()

function childrenText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(childrenText).join('')
  if (typeof node === 'object' && 'props' in node)
    return childrenText((node as { props: { children?: ReactNode } }).props.children)
  return ''
}

/* ──────────────────────────────────────────────
   Dialog
   ────────────────────────────────────────────── */

interface NotebookSummaryDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  notebookId: string | null
  notebookName?: string
}

export function NotebookSummaryDialog({
  open,
  onOpenChange,
  notebookId,
  notebookName,
}: NotebookSummaryDialogProps) {
  const { t, language } = useLanguage()
  const { requestAiConsent } = useAiConsent()
  const router = useRouter()
  const [summary, setSummary] = useState<NotebookSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const articleRef = useRef<HTMLElement>(null)

  // On open, show the cached summary if any; never call the AI without an explicit click.
  useEffect(() => {
    if (open && notebookId) {
      setSummary(summaryCache.get(notebookId) ?? null)
    } else {
      setSummary(null)
    }
  }, [open, notebookId])

  const fetchSummary = async () => {
    if (!notebookId) return

    const consented = await requestAiConsent()
    if (!consented) return

    setLoading(true)
    try {
      const response = await fetch('/api/ai/notebook-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          notebookId,
          language: document.documentElement.lang || 'en',
        }),
      })

      const data = await response.json()

      if (data.success && data.data) {
        summaryCache.set(notebookId, data.data)
        setSummary(data.data)
      } else {
        toast.error(aiErrorMessage(data, t, { fallbackKey: 'notebook.summaryError' }))
      }
    } catch {
      toast.error(t('notebook.summaryError'))
    } finally {
      setLoading(false)
    }
  }

  const handleRegenerate = async () => {
    if (!notebookId) return
    setRegenerating(true)
    await fetchSummary()
    setRegenerating(false)
  }

  const markdown = useMemo(() => (summary ? cleanSummaryMarkdown(summary.summary) : ''), [summary])
  const toc = useMemo(() => buildToc(markdown), [markdown])
  const sources = useMemo(() => summary?.sources ?? [], [summary])
  const generatedOn = summary
    ? new Date(summary.generatedAt).toLocaleString(language || undefined, {
        dateStyle: 'long',
        timeStyle: 'short',
      })
    : ''

  const openNote = useCallback(
    (n: number) => {
      const source = sources[n - 1]
      if (!source) return
      onOpenChange(false)
      router.push(noteInNotebookPath(source.id, notebookId))
    },
    [sources, notebookId, onOpenChange, router],
  )

  const components = useMemo<Components>(() => {
    const heading = (level: 2 | 3) => {
      function SummaryHeading({ children, id }: { children?: ReactNode; id?: string }) {
        return level === 2 ? (
          <h2
            id={id}
            className="summary-h2 scroll-mt-4 font-serif text-[22px] leading-tight text-foreground"
          >
            {children}
          </h2>
        ) : (
          <h3 id={id} className="summary-h3 scroll-mt-4 text-[15px] font-semibold text-foreground">
            {children}
          </h3>
        )
      }
      return SummaryHeading
    }
    return {
      h1: ({ children }) => <p className="font-semibold">{children}</p>,
      h2: heading(2),
      h3: heading(3),
      p: ({ children }) => <p className="text-[15px] leading-7 text-foreground/85">{children}</p>,
      ul: ({ children, className }) => (
        <ul
          className={cn(
            'space-y-1.5 ps-5 text-[15px] leading-7 text-foreground/85',
            className?.includes('contains-task-list')
              ? 'list-none ps-0'
              : 'list-disc marker:text-muted-foreground/60',
          )}
        >
          {children}
        </ul>
      ),
      ol: ({ children }) => (
        <ol className="list-decimal space-y-1.5 ps-5 text-[15px] leading-7 text-foreground/85 marker:text-muted-foreground">
          {children}
        </ol>
      ),
      li: ({ children, className }) => (
        <li
          className={cn(
            'ps-1',
            className?.includes('task-list-item') && 'flex items-start gap-2.5 ps-0',
          )}
        >
          {children}
        </li>
      ),
      input: ({ checked }) => (
        <span
          aria-hidden
          className={cn(
            'mt-[7px] inline-block size-3.5 shrink-0 rounded-[4px] border border-muted-foreground/50',
            checked && 'border-foreground bg-foreground',
          )}
        />
      ),
      strong: ({ children }) => (
        <strong className="font-semibold text-foreground">{children}</strong>
      ),
      blockquote: ({ children }) => (
        <blockquote className="border-s-2 border-border ps-4 text-muted-foreground">
          {children}
        </blockquote>
      ),
      code: ({ children }) => (
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">{children}</code>
      ),
      table: ({ children }) => (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">{children}</table>
        </div>
      ),
      th: ({ children }) => (
        <th className="border-b border-border px-2 py-1.5 text-start font-medium">{children}</th>
      ),
      td: ({ children }) => (
        <td className="border-b border-border/60 px-2 py-1.5 align-top">{children}</td>
      ),
      a: ({ href, children }) => {
        const m = href ? /^#note-(\d{1,3})$/.exec(href) : null
        if (m) {
          const n = Number(m[1])
          const source = sources[n - 1]
          if (!source)
            return <span className="text-muted-foreground">[{childrenText(children)}]</span>
          const title = source.title || t('ai.notebookSummary.noteNumber', { n })
          return (
            <button
              type="button"
              onClick={() => openNote(n)}
              title={t('ai.notebookSummary.openNote', { title })}
              aria-label={t('ai.notebookSummary.openNote', { title })}
              className="summary-cite mx-0.5 inline-flex h-[18px] min-w-[18px] translate-y-[-1px] items-center justify-center rounded-[5px] bg-muted px-1 align-middle font-mono text-[11px] font-medium leading-none text-muted-foreground transition-colors hover:bg-foreground hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {n}
            </button>
          )
        }
        return (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            {children}
          </a>
        )
      },
    }
  }, [sources, openNote, t])

  // Scroll-spy: the section whose heading last crossed the top of the reading area.
  useEffect(() => {
    const root = scrollRef.current
    if (!root || toc.length === 0) return
    const update = () => {
      const top = root.getBoundingClientRect().top + 24
      let current = toc[0]?.id ?? null
      for (const entry of toc) {
        const el = document.getElementById(entry.id)
        if (el && el.getBoundingClientRect().top <= top) current = entry.id
      }
      setActiveId(current)
    }
    update()
    root.addEventListener('scroll', update, { passive: true })
    return () => root.removeEventListener('scroll', update)
  }, [toc, markdown])

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setActiveId(id)
  }

  const handleExportPDF = () => {
    if (!summary || !articleRef.current) return

    const printWindow = window.open('', '_blank')
    if (!printWindow) return

    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const meta = [
      t('ai.autoLabels.notesCount', { count: summary.stats.totalNotes }),
      summary.stats.labelsUsed.length > 0
        ? `${t('notebook.labels')} ${summary.stats.labelsUsed.join(', ')}`
        : '',
      t('ai.notebookSummary.generatedOn', { date: generatedOn }),
    ]
      .filter(Boolean)
      .map(esc)
      .join(' · ')
    const tocHtml =
      toc.length > 1
        ? `<nav class="toc"><p class="toc-title">${esc(t('ai.notebookSummary.toc'))}</p><ol>${toc
            .map((e) => `<li class="l${e.level}">${esc(e.text)}</li>`)
            .join('')}</ol></nav>`
        : ''
    const sourcesHtml =
      sources.length > 0
        ? `<section class="sources"><h2>${esc(t('nav.notes'))}</h2><ol>${sources
            .map(
              (s, i) =>
                `<li>${esc(s.title || t('ai.notebookSummary.noteNumber', { n: i + 1 }))}</li>`,
            )
            .join('')}</ol></section>`
        : ''

    printWindow.document.write(`<!DOCTYPE html>
<html lang="${document.documentElement.lang || 'en'}" dir="${document.documentElement.dir || 'ltr'}">
<head>
  <meta charset="UTF-8" />
  <title>${esc(t('notebook.pdfTitle', { name: summary.notebookName }))}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, 'Segoe UI', Inter, Roboto, sans-serif; font-size: 11pt; line-height: 1.65; color: #1c1917; padding: 2cm 2.4cm; max-width: 820px; margin: 0 auto; }
    h1 { font-family: Georgia, 'Times New Roman', serif; font-size: 24pt; font-weight: normal; line-height: 1.2; }
    .meta { font-size: 9pt; color: #78716c; margin: 0.4em 0 1.6em; }
    .toc { border-top: 1px solid #e7e5e4; border-bottom: 1px solid #e7e5e4; padding: 0.8em 0; margin-bottom: 1.6em; font-size: 10pt; }
    .toc-title { text-transform: uppercase; letter-spacing: 0.08em; font-size: 8pt; color: #78716c; margin-bottom: 0.4em; }
    .toc ol { list-style: none; }
    .toc .l3 { padding-inline-start: 1.2em; color: #57534e; }
    h2 { font-family: Georgia, 'Times New Roman', serif; font-weight: normal; font-size: 16pt; margin: 1.6em 0 0.5em; padding-top: 0.6em; border-top: 1px solid #e7e5e4; }
    article > h2:first-child { border-top: 0; padding-top: 0; margin-top: 0; }
    h3 { font-size: 11.5pt; font-weight: 600; margin: 1.2em 0 0.4em; }
    p { margin-bottom: 0.7em; }
    ul, ol { padding-inline-start: 1.4em; margin-bottom: 0.8em; }
    ul.contains-task-list { list-style: none; padding-inline-start: 0; }
    li { margin-bottom: 0.3em; }
    li.task-list-item span[aria-hidden] { display: inline-block; width: 0.8em; height: 0.8em; border: 1px solid #a8a29e; border-radius: 2px; margin-inline-end: 0.5em; }
    strong { font-weight: 600; }
    .summary-cite { border: 0; background: #f5f5f4; color: #57534e; font: 600 7.5pt ui-monospace, monospace; padding: 0 0.3em; border-radius: 3px; vertical-align: 1px; }
    .sources { margin-top: 2em; font-size: 9pt; color: #57534e; }
    .sources h2 { font-size: 11pt; }
    h2, h3 { break-after: avoid; }
    li, p { break-inside: avoid; }
    @page { margin: 1.5cm; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <h1>${esc(summary.notebookName)}</h1>
  <p class="meta">${meta}</p>
  ${tocHtml}
  <article>${articleRef.current.innerHTML}</article>
  ${sourcesHtml}
</body>
</html>`)

    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => {
      printWindow.print()
    }, 300)
  }

  if (loading && !summary) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="overflow-y-auto"
          style={{ maxWidth: 'min(48rem, 95vw)', maxHeight: '90vh' }}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>{t('notebook.generating')}</DialogTitle>
            <DialogDescription>{t('notebook.generatingDescription')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <p className="mt-4 text-sm text-muted-foreground">{t('notebook.generating')}</p>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  if (!summary) {
    if (!open || !notebookId) return null
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent style={{ maxWidth: 'min(32rem, 95vw)' }}>
          <DialogHeader>
            <DialogTitle className="font-serif text-xl font-normal">
              {t('notebook.summary')}
            </DialogTitle>
            <DialogDescription>
              {notebookName
                ? t('ai.notebookSummary.introWithName', { notebook: notebookName })
                : t('ai.notebookSummary.intro')}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-stretch gap-2 pt-2">
            <Button onClick={fetchSummary}>{t('ai.notebookSummary.generate')}</Button>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  const metaParts = [
    t('ai.autoLabels.notesCount', { count: summary.stats.totalNotes }),
    summary.stats.labelsUsed.length > 0 ? summary.stats.labelsUsed.join(', ') : null,
    t('ai.notebookSummary.generatedOn', { date: generatedOn }),
  ].filter(Boolean) as string[]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex flex-col gap-0 overflow-hidden p-0"
        style={{ maxWidth: 'min(68rem, 95vw)', height: '90vh' }}
      >
        {/* Header */}
        <div className="flex-shrink-0 border-b border-border/70 px-6 pb-4 pt-5 pe-14">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{t('notebook.summary')}</p>
              <DialogTitle className="mt-1 truncate font-serif text-[26px] font-normal leading-tight text-foreground">
                {summary.notebookName}
              </DialogTitle>
              <DialogDescription className="mt-1 text-[13px] text-muted-foreground">
                {metaParts.join(' · ')}
              </DialogDescription>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleExportPDF} className="gap-2">
                <Download className="h-4 w-4" />
                {t('ai.notebookSummary.exportPDF')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRegenerate}
                disabled={regenerating || loading}
                className="gap-2"
              >
                <RefreshCw className={cn('h-4 w-4', regenerating && 'animate-spin')} />
                {regenerating
                  ? t('ai.notebookSummary.regenerating')
                  : t('ai.notebookSummary.regenerateShort')}
              </Button>
            </div>
          </div>
        </div>

        {/* Body: contents on the side, reading column */}
        <div ref={scrollRef} className="relative flex-1 overflow-y-auto">
          <div className="mx-auto flex max-w-[62rem] gap-10 px-6 py-8 lg:px-10">
            {toc.length > 1 && (
              <nav
                aria-label={t('ai.notebookSummary.toc')}
                className="hidden w-52 shrink-0 md:block"
              >
                <div className="sticky top-8">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    {t('ai.notebookSummary.toc')}
                  </p>
                  <ol className="space-y-px border-s border-border/70">
                    {toc.map((entry) => (
                      <li key={entry.id}>
                        <button
                          type="button"
                          onClick={() => scrollToSection(entry.id)}
                          aria-current={activeId === entry.id ? 'location' : undefined}
                          className={cn(
                            '-ms-px block w-full border-s py-1 text-start leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                            entry.level === 2 ? 'ps-3 text-[13px]' : 'ps-6 text-[12.5px]',
                            activeId === entry.id
                              ? 'border-foreground font-medium text-foreground'
                              : 'border-transparent text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <span className="line-clamp-2">{entry.text}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              </nav>
            )}
            <article
              ref={articleRef}
              className={cn(
                'min-w-0 max-w-[68ch] flex-1',
                '[&>*+*]:mt-4 [&>.summary-h2]:mt-10 [&>.summary-h2]:border-t [&>.summary-h2]:border-border/60 [&>.summary-h2]:pt-8 [&>.summary-h2:first-child]:mt-0 [&>.summary-h2:first-child]:border-t-0 [&>.summary-h2:first-child]:pt-0',
                '[&>.summary-h3]:mt-7 [&>.summary-h2+.summary-h3]:mt-5 [&>.summary-h2+*]:mt-3 [&>.summary-h3+*]:mt-2',
              )}
            >
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkSectionIds]} components={components}>
                {linkCitations(markdown)}
              </ReactMarkdown>
            </article>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
