'use client'

import { useEffect, useState } from 'react'
import { useLanguage } from '@/lib/i18n'
import type { NotebookHue } from '@/lib/theme/notebook-colors'

const previewCache = new Map<string, string>()

function plainText(html: string): string {
  return html
    .replace(/<\/(p|h[1-6]|li|div|blockquote|pre)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
}

/** Right pane of the palette for a recently opened note: path, title and the start of its text. */
export function SearchRecentPreview({
  noteId,
  title,
  path,
  hue,
  onOpen,
}: {
  noteId: string
  title: string
  path: string
  hue: NotebookHue
  onOpen: () => void
}) {
  const { t } = useLanguage()
  const [text, setText] = useState<string | null>(previewCache.get(noteId) ?? null)

  useEffect(() => {
    const cached = previewCache.get(noteId)
    if (cached !== undefined) {
      setText(cached)
      return
    }
    setText(null)
    let cancelled = false
    void fetch(`/api/notes/${encodeURIComponent(noteId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const content =
          typeof data?.data?.content === 'string' ? plainText(data.data.content).slice(0, 900) : ''
        previewCache.set(noteId, content)
        if (!cancelled) setText(content)
      })
      .catch(() => {
        if (!cancelled) setText('')
      })
    return () => {
      cancelled = true
    }
  }, [noteId])

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex flex-1 flex-col overflow-hidden px-7 pt-7">
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-[3px]"
            style={{ background: hue.solid }}
          />
          <span className="truncate" dir="auto">
            {path}
          </span>
        </div>
        <h4
          className="mt-2 font-serif text-[28px] font-normal leading-[1.15] tracking-[-0.015em] text-foreground"
          dir="auto"
        >
          {title}
        </h4>
        <div
          className="mt-5 min-h-0 flex-1 overflow-y-auto border-t border-border pt-4 pb-4"
          dir="auto"
        >
          {text === null ? (
            <div className="space-y-2" aria-hidden>
              <div className="h-3 w-4/5 rounded bg-muted" />
              <div className="h-3 w-3/5 rounded bg-muted" />
            </div>
          ) : (
            <p className="whitespace-pre-line text-[13px] leading-relaxed text-body-ink">{text}</p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-end border-t border-border px-5 py-3">
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex h-[34px] items-center gap-2 rounded-full bg-foreground px-4 text-[13px] font-medium text-background transition-colors hover:bg-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>{t('searchModal.openInEditor')}</span>
          <kbd className="font-mono text-xs opacity-70" aria-hidden>
            ↵
          </kbd>
        </button>
      </div>
    </div>
  )
}
