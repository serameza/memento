'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import type { EchoConnection } from '@/lib/ai/echo-connections-client'

/**
 * Memory Echo while writing. The related note is shown where the eye already is:
 *
 * - `margin` (computer, wide enough): a "Memento remembers" card in the margin of the page,
 *   beside the paragraph being written. It follows the caret from block to block and always
 *   stays on screen while scrolling. Shown open by default; the cross folds it into a pill.
 * - `corner` (computer, no room in the margin, e.g. inspector open): a pill in the bottom corner
 *   of the reading column, the card opens above it.
 * - `floating` (phone): a pill above the bottom toolbar, the card opens above it.
 *
 * ⌘⇧E / Ctrl+Shift+E opens or folds the card everywhere. A new top related note after a save
 * makes the pill (or the open card) pulse once.
 */
type EchoPlacement = 'margin' | 'corner' | 'floating'

type Props = {
  /** null while Memento is still searching, empty when nothing is related: in both cases nothing is shown. */
  connections: EchoConnection[] | null
  onSeeAll: () => void
  placement: EchoPlacement
  /** `margin` only: the note's article (the card is positioned beside it) and its scroll container. */
  articleRef?: RefObject<HTMLElement | null>
  scrollRootRef?: RefObject<HTMLElement | null>
}

/** Width of the margin card and the gap between the text and the card. */
const MARGIN_CARD_W = 272
const MARGIN_GAP = 32
/** Room the card needs after the text: card, gap, and a little air before the window edge. */
const MARGIN_NEED = MARGIN_CARD_W + MARGIN_GAP + 16
/** Horizontal padding of the column around the article (px-8). */
const COLUMN_PADDING = 32
/** Height of the sticky note header, plus breathing room. */
const HEADER_OFFSET = 52 + 16
const DESKTOP_QUERY = '(min-width: 768px)'

type EchoLayout = {
  placement: EchoPlacement
  /**
   * `margin` only: when the centred text leaves too little room, the text and the card are
   * centred together (the text moves towards the start by this many px of margin).
   */
  articleShift: number | null
}

/**
 * Where Memory Echo fits in the full-page editor: in the margin beside the text when the column
 * is wide enough (moving the text a little if needed), otherwise in the corner of the reading
 * column; on a phone, above the bottom toolbar. Recomputed when the window, the column
 * (inspector opened) or the text width changes.
 */
export function useEchoPlacement(
  scrollRootRef: RefObject<HTMLElement | null>,
  articleRef: RefObject<HTMLElement | null>,
): EchoLayout {
  const [layout, setLayout] = useState<EchoLayout>({ placement: 'corner', articleShift: null })
  useLayoutEffect(() => {
    const root = scrollRootRef.current
    const article = articleRef.current
    if (!root || !article) return
    const mq = window.matchMedia(DESKTOP_QUERY)
    const set = (next: EchoLayout) =>
      setLayout((prev) =>
        prev.placement === next.placement && prev.articleShift === next.articleShift ? prev : next,
      )
    const compute = () => {
      if (!mq.matches) return set({ placement: 'floating', articleShift: null })
      const rootW = root.clientWidth
      const textW = article.offsetWidth
      // Centred text: room after it. Enough → nothing moves.
      if ((rootW - textW) / 2 >= MARGIN_NEED)
        return set({ placement: 'margin', articleShift: null })
      // Text against the start padding: room after it. Enough → centre text + card together.
      if (rootW - COLUMN_PADDING - textW >= MARGIN_NEED) {
        const groupStart = (rootW - textW - MARGIN_NEED) / 2
        return set({
          placement: 'margin',
          articleShift: Math.round(Math.max(0, groupStart - COLUMN_PADDING)),
        })
      }
      set({ placement: 'corner', articleShift: null })
    }
    compute()
    const ro = new ResizeObserver(compute)
    ro.observe(root)
    ro.observe(article)
    mq.addEventListener('change', compute)
    return () => {
      ro.disconnect()
      mq.removeEventListener('change', compute)
    }
  }, [scrollRootRef, articleRef])
  return layout
}

/** Plain excerpt of the related note, without its title repeated at the start. */
function excerptOf(conn: EchoConnection): string {
  // One sentence per block: a heading or a list item without final punctuation gets a period,
  // so blocks do not run into each other ("Budget Contrainte…").
  const title = (conn.title || '').replace(/\s+/g, ' ').trim()
  const lines = (conn.content || '')
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  // The plain text starts with the title: drop it, the title is shown under the excerpt.
  if (title && lines[0] === title) lines.shift()
  else if (title && lines[0]?.startsWith(title)) lines[0] = lines[0].slice(title.length).trim()
  let text = lines.map((line) => (/[.!?:;»…]$/.test(line) ? line : `${line}.`)).join(' ')
  // Front matter ("key: 'value'" pairs, --- rules) and Markdown marks are not part of the idea.
  const head = text.slice(0, 400)
  const meta = [...head.matchAll(/\b[\w-]+:\s*(?:'[^']*'|"[^"]*")/g)]
  if (meta.length >= 2) {
    const last = meta[meta.length - 1]
    text = text
      .slice((last.index ?? 0) + last[0].length)
      .replace(/^\s*-{3,}/, '')
      .trim()
  }
  text = text
    .replace(/[#>*_`|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,])/g, '$1')
    .trim()
  return text.length > 180 ? `${text.slice(0, 180).trimEnd()}…` : text
}

/**
 * Margin card position: beside the block holding the caret (or the top of the note before any
 * click), kept inside the visible part of the column while scrolling.
 */
function useMarginTop(
  enabled: boolean,
  articleRef: RefObject<HTMLElement | null> | undefined,
  scrollRootRef: RefObject<HTMLElement | null> | undefined,
  cardRef: RefObject<HTMLElement | null>,
): number {
  const [top, setTop] = useState(0)
  const anchor = useRef<number | null>(null)

  useEffect(() => {
    const article = articleRef?.current
    const root = scrollRootRef?.current
    if (!enabled || !article || !root) return
    let frame = 0

    const place = () => {
      frame = 0
      const a = article.getBoundingClientRect()
      const r = root.getBoundingClientRect()
      const h = cardRef.current?.offsetHeight ?? 0
      const visibleTop = r.top + HEADER_OFFSET - a.top
      const visibleBottom = r.bottom - 16 - h - a.top
      const wanted = Math.max(anchor.current ?? 0, visibleTop)
      const next = Math.max(0, Math.min(wanted, visibleBottom, a.height - h))
      setTop((prev) => (Math.abs(prev - next) < 1 ? prev : next))
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(place)
    }

    // The caret's block in the editor (a paragraph, a heading, a list item…): the card sits
    // beside it. The caret moving inside the same block does not move the card.
    const onSelection = () => {
      const sel = window.getSelection()
      const node = sel && sel.rangeCount > 0 ? sel.anchorNode : null
      const el = node instanceof Element ? node : node?.parentElement
      const editor = el?.closest('.ProseMirror')
      if (!el || !editor || !article.contains(editor)) return
      let block: Element = el
      while (block.parentElement && block.parentElement !== editor) block = block.parentElement
      const next = block.getBoundingClientRect().top - article.getBoundingClientRect().top
      if (anchor.current === null || Math.abs(anchor.current - next) >= 1) {
        anchor.current = next
        schedule()
      }
    }

    place()
    const ro = new ResizeObserver(schedule)
    ro.observe(article)
    ro.observe(root)
    if (cardRef.current) ro.observe(cardRef.current)
    root.addEventListener('scroll', schedule, { passive: true })
    document.addEventListener('selectionchange', onSelection)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      ro.disconnect()
      root.removeEventListener('scroll', schedule)
      document.removeEventListener('selectionchange', onSelection)
    }
  }, [enabled, articleRef, scrollRootRef, cardRef])

  return top
}

export function MemoryEchoPill({
  connections: maybeConnections,
  onSeeAll,
  placement,
  articleRef,
  scrollRootRef,
}: Props) {
  const isMargin = placement === 'margin'
  const connections = maybeConnections ?? []
  const { t } = useLanguage()
  const router = useRouter()
  // In the margin the card is open from the start: Memory Echo comes to the writer.
  const [open, setOpen] = useState(isMargin)
  const [index, setIndex] = useState(0)
  const [pulse, setPulse] = useState(false)
  const firstId = connections[0]?.noteId
  const prevFirst = useRef<string | undefined>(undefined)
  const cardRef = useRef<HTMLDivElement>(null)
  const marginTop = useMarginTop(isMargin, articleRef, scrollRootRef, cardRef)

  // Moving between the margin and the corner (inspector opened, window resized): open in the
  // margin, folded in the corner.
  useEffect(() => {
    setOpen(isMargin)
  }, [isMargin])

  // A different top related note after a save: show it first and pulse once.
  useEffect(() => {
    if (prevFirst.current !== undefined && firstId && firstId !== prevFirst.current) {
      setIndex(0)
      setPulse(true)
      const timer = window.setTimeout(() => setPulse(false), 2400)
      prevFirst.current = firstId
      return () => window.clearTimeout(timer)
    }
    prevFirst.current = firstId
  }, [firstId])

  useEffect(() => {
    if (index >= connections.length) setIndex(0)
  }, [connections.length, index])

  const toggle = useCallback(() => {
    setOpen((o) => {
      return !o
    })
  }, [])

  // ⌘⇧E / Ctrl+Shift+E opens or folds the card; Escape folds it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.code === 'KeyE') {
        e.preventDefault()
        e.stopPropagation()
        toggle()
      } else if (e.key === 'Escape' && open && !isMargin) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [toggle, open, isMargin])

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
  const shortcut = isMac ? '⌘⇧E' : 'Ctrl+Shift+E'

  const wrapperClass = isMargin
    ? 'pointer-events-none absolute start-full top-0 z-20 hidden flex-col items-start gap-3 md:flex motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out'
    : placement === 'corner'
      ? 'pointer-events-none absolute bottom-6 end-6 z-30 flex flex-col items-end gap-3'
      : 'pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] end-4 z-30 flex flex-col items-end gap-3'
  const wrapperStyle = isMargin
    ? {
        width: MARGIN_CARD_W,
        marginInlineStart: MARGIN_GAP,
        transform: `translateY(${marginTop}px)`,
      }
    : undefined

  // Still searching, or nothing related: nothing is shown (the count on the inspector button says enough).
  if (connections.length === 0) return null
  const conn = connections[Math.min(index, connections.length - 1)]
  const excerpt = excerptOf(conn)
  const countLabel =
    connections.length === 1
      ? t('noteInspector.echoLineOne')
      : t('noteInspector.echoLine', { count: connections.length })

  return (
    <div ref={cardRef} className={wrapperClass} style={wrapperStyle}>
      {open && (
        <div
          role="dialog"
          aria-label={t('noteInspector.echoCard.remembers')}
          className={cn(
            'pointer-events-auto overflow-hidden border border-border bg-card animate-in fade-in duration-300 motion-reduce:animate-none',
            isMargin
              ? 'w-full rounded-[18px] shadow-[0_18px_40px_-26px_rgb(0_0_0/0.35)]'
              : 'w-[340px] max-w-[calc(100vw-2rem)] rounded-[22px] shadow-[0_30px_60px_-24px_rgb(0_0_0/0.35)] slide-in-from-bottom-3',
            pulse && isMargin && 'ring-2 ring-ai/40',
          )}
        >
          {conn.image && (
            <img
              src={conn.image}
              alt=""
              className={cn('w-full object-cover', isMargin ? 'h-[104px]' : 'h-[130px]')}
              onError={(e) => {
                e.currentTarget.style.display = 'none'
              }}
            />
          )}
          <div className={isMargin ? 'px-4 pb-3.5 pt-3.5' : 'px-5 pb-4 pt-4'}>
            <div className="flex items-center gap-2">
              <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-ai">
                <Sparkles className="size-3.5 shrink-0" aria-hidden />
                {t('noteInspector.echoCard.remembers')}
              </span>
              <span className="ms-auto whitespace-nowrap font-mono text-[11px] tabular-nums text-muted-foreground">
                {index + 1}/{connections.length}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('noteInspector.echoCard.close')}
                title={`${t('noteInspector.echoCard.close')} (${shortcut})`}
                className="-me-1 flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
            {excerpt && (
              <p
                className={cn(
                  'mt-2 font-serif leading-snug text-foreground',
                  isMargin ? 'text-[16px]' : 'text-[18px]',
                )}
                dir="auto"
              >
                «{' '}
                <span className="bg-[linear-gradient(transparent_58%,rgb(244_213_138/0.75)_58%)]">
                  {excerpt}
                </span>{' '}
                »
              </p>
            )}
            <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
              <span
                className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground"
                dir="auto"
              >
                {conn.title || t('memoryEcho.comparison.untitled')}
              </span>
              {connections.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setIndex((i) => (i - 1 + connections.length) % connections.length)
                    }
                    aria-label={t('noteInspector.echoCard.previous')}
                    className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIndex((i) => (i + 1) % connections.length)}
                    aria-label={t('noteInspector.echoCard.next')}
                    className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronRight className="size-4 rtl:-scale-x-100" aria-hidden />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  router.push(`/home?openNote=${conn.noteId}`)
                }}
                className="shrink-0 rounded text-[13px] font-semibold text-ai hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t('noteInspector.echoCard.open')}{' '}
                <span aria-hidden className="inline-block rtl:-scale-x-100">
                  →
                </span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isMargin) setOpen(false)
                onSeeAll()
              }}
              className="mt-2 text-[12px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none"
            >
              {t('noteInspector.echoCard.seeAll')}
            </button>
          </div>
        </div>
      )}
      {/* The pill: the card's folded form (always shown in the corner and on a phone). */}
      {!(isMargin && open) && (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          title={`${t('noteInspector.echoCard.toggle')} (${shortcut})`}
          className={cn(
            'pointer-events-auto flex items-center gap-2 whitespace-nowrap rounded-full bg-ai font-semibold text-ai-foreground transition-[transform,filter] duration-150 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none',
            isMargin
              ? 'h-8 ps-3 pe-3.5 text-[12.5px]'
              : 'h-10 ps-3.5 pe-4 text-[13px] shadow-[0_14px_30px_-12px_rgb(31_79_76/0.65)]',
            pulse && 'animate-bounce motion-reduce:animate-none',
          )}
        >
          <Sparkles className="size-4" aria-hidden />
          {countLabel}
        </button>
      )}
    </div>
  )
}
