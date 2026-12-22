'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { motion, AnimatePresence, useReducedMotion } from 'motion/react'
import { ArrowRight, Check, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { GeneratedCover } from '@/components/generated-cover'
import { localeForLanguage } from '@/components/dashboard-today-format'
import type { NotebookHue } from '@/lib/theme/notebook-colors'
import {
  GRADES,
  GRADE_META,
  formatDuration,
  formatInDays,
  nextIntervalDays,
  type DeckSummary,
  type FlashcardItem,
  type SessionGrade,
} from './revision-shared'

interface NextDeck {
  deck: DeckSummary
  hue: NotebookHue
}

/**
 * Focus mode review session.
 * A full-screen layer above the app (no sidebar): shell margin, one canvas, one big card.
 * Space reveals the answer, 1–4 grade it (real SM-2 delay shown on each button), Esc leaves.
 */
export function RevisionSession({
  title,
  hue,
  cards,
  currentIndex,
  isFlipped,
  finished,
  reviewing,
  highlightedGrade,
  grades,
  durationSeconds,
  streak,
  retainedWeek,
  nextDecks,
  onFlip,
  onGrade,
  onPrev,
  onNext,
  onExit,
  onStartDeck,
  onReviewAll,
}: {
  title: string
  hue: NotebookHue
  cards: FlashcardItem[]
  currentIndex: number
  isFlipped: boolean
  finished: boolean
  reviewing: boolean
  highlightedGrade: SessionGrade | null
  grades: Record<string, SessionGrade>
  durationSeconds: number
  streak: number
  /** Share of reviews graded ≥ 3 over the last 7 days, null without reviews. */
  retainedWeek: number | null
  nextDecks: NextDeck[]
  onFlip: () => void
  onGrade: (grade: SessionGrade) => void
  onPrev: () => void
  onNext: () => void
  onExit: () => void
  onStartDeck: (deckId: string) => void
  onReviewAll: () => void
}) {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)
  const reduceMotion = useReducedMotion()
  const rootRef = useRef<HTMLDivElement>(null)
  const card = cards[currentIndex]
  const busy = reviewing || highlightedGrade !== null
  const total = cards.length
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })
  const num = (n: number) => n.toLocaleString(locale)

  // Focus the layer on open, give it back on close; freeze the page behind.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    rootRef.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [])

  // Keyboard: Esc leaves, Space flips, 1–4 grade once the answer is shown.
  const latest = useRef({ finished, isFlipped, busy, card, onFlip, onGrade, onExit })
  latest.current = { finished, isFlipped, busy, card, onFlip, onGrade, onExit }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const s = latest.current
      if (e.key === 'Escape') {
        e.preventDefault()
        s.onExit()
        return
      }
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable="true"]')) return
      if (s.finished || !s.card) return
      if (e.code === 'Space') {
        // A focused button already reacts to Space natively.
        if (target?.closest('button, a')) return
        e.preventDefault()
        if (!s.busy) s.onFlip()
        return
      }
      if (s.isFlipped && !s.busy && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault()
        s.onGrade(Number(e.key) as SessionGrade)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const fade = reduceMotion
    ? {
        initial: false as const,
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0 },
      }
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0 },
        transition: { duration: 0.18, ease: 'easeOut' as const },
      }

  const gradeLabel = (g: SessionGrade) => t(`appViews.revision.${GRADE_META[g].key}`)

  const counts = { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<SessionGrade, number>
  Object.values(grades).forEach((g) => {
    counts[g] += 1
  })
  const reviewedCount = Object.keys(grades).length
  const newMastered = Object.values(grades).filter((g) => g >= 3).length

  const sourceTitle = card?.noteTitle?.trim() || null

  const layer = (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('appViews.revision.sessionLabel', { name: title })}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex bg-shell p-2 outline-none"
    >
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto rounded-2xl border border-canvas-border bg-background">
        {/* Barre de session */}
        <div className="flex min-h-[60px] shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:px-5">
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            onClick={onExit}
            aria-label={t('flashcards.exitSession')}
            title={t('flashcards.exitSession')}
            className="rounded-[10px] text-muted-foreground"
          >
            <X size={18} />
          </Button>
          <span className="flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-[3px]"
              style={{ background: hue.solid }}
            />
            <bdi className="truncate">{title}</bdi>
          </span>
          {!finished && total > 0 ? (
            <div className="order-last flex basis-full items-center gap-2 px-1 sm:order-none sm:mx-auto sm:max-w-[520px] sm:flex-1 sm:basis-auto sm:px-0">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={currentIndex === 0 || busy}
                onClick={onPrev}
                aria-label={t('flashcards.previous')}
                title={t('flashcards.previous')}
                className="text-muted-foreground"
              >
                <ChevronLeft size={16} className="rtl:-scale-x-100" />
              </Button>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={currentIndex + 1}
                aria-label={t('appViews.revision.sessionProgress')}
                className="h-1 flex-1 overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-foreground transition-[width] duration-200 ease-out motion-reduce:transition-none"
                  style={{ width: `${((currentIndex + 1) / total) * 100}%` }}
                />
              </div>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {num(currentIndex + 1)} / {num(total)}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={currentIndex >= total - 1 || busy}
                onClick={onNext}
                aria-label={t('flashcards.next')}
                title={t('flashcards.next')}
                className="text-muted-foreground"
              >
                <ChevronRight size={16} className="rtl:-scale-x-100" />
              </Button>
            </div>
          ) : (
            <span className="flex-1" />
          )}
          {streak > 0 ? (
            <span className="ms-auto font-mono text-xs text-muted-foreground sm:ms-0">
              {t('appViews.revision.sessionStreak', { count: num(streak) })}
            </span>
          ) : null}
        </div>

        {/* Carte */}
        <div className="flex flex-1 flex-col items-center justify-center gap-7 px-3 pb-10 pt-4 sm:px-6 sm:pt-6">
          <AnimatePresence mode="wait" initial={false}>
            {!finished && card ? (
              <motion.div
                key={`card-${card.id}`}
                {...fade}
                className="flex w-full max-w-[760px] flex-col items-center gap-7"
              >
                <article
                  aria-live="polite"
                  className="w-full overflow-hidden rounded-[24px] border border-border bg-card shadow-warm"
                >
                  <div className="flex flex-col gap-[18px] px-6 pb-8 pt-8 sm:px-[52px] sm:pb-9 sm:pt-11">
                    {sourceTitle ? (
                      <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                        <span className="size-[22px] shrink-0 overflow-hidden rounded-[6px]">
                          <GeneratedCover seed={card.noteId ?? card.id} hue={hue} square />
                        </span>
                        <span className="truncate">
                          {(() => {
                            const [before, after = ''] = t('appViews.revision.sourceFrom', {
                              title: '\u0001',
                            }).split('\u0001')
                            return (
                              <>
                                {before}
                                <bdi>{sourceTitle}</bdi>
                                {after}
                              </>
                            )
                          })()}
                        </span>
                      </span>
                    ) : null}
                    <h2
                      dir="auto"
                      className="whitespace-pre-wrap text-start break-words font-serif text-[28px] font-normal leading-[1.15] tracking-[-0.02em] text-foreground [overflow-wrap:anywhere] sm:text-[40px]"
                    >
                      {card.front}
                    </h2>
                  </div>
                  <AnimatePresence initial={false}>
                    {isFlipped ? (
                      <motion.div
                        key="answer"
                        initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
                        className="overflow-hidden"
                      >
                        <div className="flex flex-col gap-3.5 border-t border-dashed border-foreground/20 bg-surface-subtle px-6 pb-9 pt-7 sm:px-[52px] sm:pb-10 sm:pt-8">
                          <span className="text-xs font-medium text-muted-foreground">
                            {t('appViews.revision.answer')}
                          </span>
                          <p
                            dir="auto"
                            className="whitespace-pre-wrap break-words text-start font-serif text-[22px] leading-[1.3] text-foreground [overflow-wrap:anywhere] sm:text-[28px]"
                          >
                            {card.back}
                          </p>
                          {card.noteId ? (
                            <Link
                              href={`/home?openNote=${encodeURIComponent(card.noteId)}`}
                              className="inline-flex w-fit items-center gap-1 rounded-sm text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {t('appViews.revision.openNote')}
                              <ArrowRight size={13} aria-hidden className="rtl:-scale-x-100" />
                            </Link>
                          ) : null}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </article>

                {isFlipped ? (
                  <div
                    className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4"
                    role="group"
                    aria-label={t('flashcards.ratePrompt')}
                  >
                    {GRADES.map((g) => {
                      const days = nextIntervalDays(card, g)
                      const when = formatInDays(days, locale)
                      const isInk = g === 3
                      const isSelected = highlightedGrade === g
                      const isDimmed = highlightedGrade !== null && !isSelected
                      return (
                        <button
                          key={g}
                          type="button"
                          disabled={busy}
                          onClick={() => onGrade(g)}
                          aria-pressed={isSelected}
                          aria-keyshortcuts={String(g)}
                          aria-label={t('appViews.revision.gradeAria', {
                            label: gradeLabel(g),
                            when,
                            key: g,
                          })}
                          className={cn(
                            'flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl p-2.5 transition-[opacity,background-color,box-shadow] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none disabled:cursor-default',
                            isInk
                              ? 'bg-foreground text-background enabled:hover:bg-foreground/85'
                              : 'border border-border bg-card enabled:hover:bg-accent',
                            isSelected &&
                              'ring-2 ring-foreground/35 ring-offset-2 ring-offset-background',
                            isDimmed && 'opacity-40',
                          )}
                        >
                          <span
                            className={cn(
                              'flex items-center gap-1.5 text-sm font-medium',
                              !isInk && GRADE_META[g].text,
                            )}
                          >
                            {isSelected ? <Check size={14} aria-hidden /> : null}
                            {gradeLabel(g)}
                          </span>
                          <span
                            className={cn(
                              'font-mono text-xs tabular-nums',
                              isInk ? 'text-background/75' : 'text-muted-foreground',
                            )}
                          >
                            {num(g)} · {when}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ink"
                    onClick={onFlip}
                    disabled={busy}
                    className="min-h-16 w-full rounded-2xl text-sm"
                  >
                    {t('appViews.revision.showAnswer')}
                    <span className="font-mono text-xs text-background/75">
                      · {t('appViews.revision.spaceKey')}
                    </span>
                  </Button>
                )}
                <p className="text-center text-xs text-muted-foreground max-sm:hidden">
                  {t('appViews.revision.keyboardHint')}
                </p>
              </motion.div>
            ) : total === 0 ? (
              <motion.div
                key="uptodate"
                {...fade}
                className="flex w-full max-w-[640px] flex-col items-center gap-4 text-center"
              >
                <h2 className="font-serif text-[32px] font-normal leading-[1.1] tracking-[-0.02em] text-foreground sm:text-[40px]">
                  {t('appViews.revision.deckUpToDate')}
                </h2>
                <p className="font-serif text-[20px] leading-[1.45] text-body-ink">
                  {t('appViews.revision.deckUpToDateHint')}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 rounded-full px-4"
                    onClick={onReviewAll}
                  >
                    {t('flashcards.reviewModeAll')}
                  </Button>
                  <Button type="button" variant="ink" className="h-10 px-5" onClick={onExit}>
                    {t('appViews.revision.backToDecks')}
                  </Button>
                </div>
              </motion.div>
            ) : (
              <motion.div key="finished" {...fade} className="w-full max-w-[760px]">
                <article className="overflow-hidden rounded-[24px] border border-border bg-card shadow-warm">
                  <div className="flex flex-col gap-3 px-6 pb-8 pt-8 sm:px-[52px] sm:pt-11">
                    <h2 className="font-serif text-[32px] font-normal leading-[1.1] tracking-[-0.02em] text-foreground sm:text-[40px]">
                      {t('flashcards.sessionComplete')}
                    </h2>
                    <p className="font-serif text-[20px] leading-[1.45] text-body-ink">
                      {t(
                        reviewedCount === 1
                          ? 'appViews.revision.finishedOne'
                          : 'appViews.revision.finishedOther',
                        {
                          count: num(reviewedCount),
                          duration: formatDuration(durationSeconds, locale),
                        },
                      )}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-6 border-t border-dashed border-foreground/20 bg-surface-subtle px-6 py-8 sm:grid-cols-4 sm:px-[52px]">
                    {GRADES.map((g) => (
                      <div key={g}>
                        <span className="block font-serif text-[40px] leading-none text-foreground tabular-nums">
                          {num(counts[g])}
                        </span>
                        <span
                          className={cn(
                            'mt-2 block text-[13px] font-medium',
                            GRADE_META[g].text || 'text-foreground',
                          )}
                        >
                          {gradeLabel(g)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5 sm:px-[52px]">
                    <p className="text-[13px] text-muted-foreground">
                      {t('appViews.revision.finishedMastered', { count: num(newMastered) })}
                    </p>
                    <Button type="button" variant="ink" className="h-10 px-5" onClick={onExit}>
                      {t('appViews.revision.backToDecks')}
                    </Button>
                  </div>
                </article>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Ensuite */}
        {nextDecks.length > 0 || retainedWeek !== null ? (
          <div className="flex shrink-0 flex-wrap items-center gap-x-[18px] gap-y-3 border-t border-border px-4 py-4 sm:px-7 sm:pb-[22px] sm:pt-[18px]">
            {nextDecks.length > 0 ? (
              <>
                <span className="text-[13px] font-medium text-foreground">
                  {t('appViews.revision.nextUp')}
                </span>
                {nextDecks.map(({ deck, hue: h }) => (
                  <button
                    key={deck.id}
                    type="button"
                    onClick={() => onStartDeck(deck.id)}
                    className="flex min-w-0 items-center gap-2.5 rounded-xl border border-border bg-card py-2 pe-3 ps-2 text-start transition-shadow duration-150 ease-out hover:shadow-warm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                  >
                    <span className="size-8 shrink-0 overflow-hidden rounded-lg">
                      <GeneratedCover seed={deck.id} hue={h} square />
                    </span>
                    <span className="min-w-0">
                      <bdi className="block max-w-[180px] truncate text-[13px] font-medium text-foreground">
                        {deck.name}
                      </bdi>
                      <span className="block font-mono text-xs text-muted-foreground tabular-nums">
                        {t(
                          deck.dueCount === 1
                            ? 'appViews.revision.cardsOne'
                            : 'appViews.revision.cardsOther',
                          { count: num(deck.dueCount) },
                        )}
                      </span>
                    </span>
                  </button>
                ))}
              </>
            ) : null}
            <span className="flex-1" />
            {retainedWeek !== null ? (
              <span className="flex items-baseline gap-2 text-[13px] text-muted-foreground">
                {t('appViews.revision.retainedWeek')}
                <span className="font-serif text-xl text-foreground tabular-nums">
                  {percent.format(retainedWeek / 100)}
                </span>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )

  return createPortal(layer, document.body)
}
