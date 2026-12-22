'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Lightbulb, RotateCcw, Shuffle, X } from 'lucide-react'
import { MathText } from '@/components/interactive-page/math-text'
import { usePageContext } from '@/components/interactive-page/page-context'
import { PageMd } from '@/components/interactive-page/page-md'
import { fillLabel } from '@/lib/interactive-page/labels'
import { plainText } from '@/lib/interactive-page/math-text'
import type {
  ChecklistBlock,
  ExerciseBlock,
  FlashcardsBlock,
  QuizBlock,
  TimelineBlock,
} from '@/lib/interactive-page'
import { cn } from '@/lib/utils'

function Head({ title, kind }: { title?: string; kind: string }) {
  return (
    <div className="ip-figure-head">
      {title ? <MathText as="h3" className="ip-figure-title" text={title} /> : <span />}
      <span className="ip-figure-kind">{kind}</span>
    </div>
  )
}

// ── Quiz ─────────────────────────────────────────────────────────────────────

export function QuizBlockView({ block }: { block: QuizBlock }) {
  const { labels } = usePageContext()
  const uid = useId()
  const total = block.questions.length
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<number[]>([])
  const [checked, setChecked] = useState(false)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)

  const q = block.questions[index]!
  const multiple = q.answer.length > 1
  const isRight = useMemo(
    () => selected.length === q.answer.length && q.answer.every((a) => selected.includes(a)),
    [selected, q.answer],
  )

  const toggle = (i: number) => {
    if (checked) return
    setSelected((s) => (multiple ? (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]) : [i]))
  }
  const check = () => {
    if (!selected.length) return
    setChecked(true)
    if (isRight) setScore((n) => n + 1)
  }
  const next = () => {
    if (index + 1 >= total) {
      setDone(true)
      return
    }
    setIndex(index + 1)
    setSelected([])
    setChecked(false)
  }
  const restart = () => {
    setIndex(0)
    setSelected([])
    setChecked(false)
    setScore(0)
    setDone(false)
  }

  if (done) {
    return (
      <figure className="ip-figure ip-quiz" data-state="done">
        <Head title={block.title} kind={labels.quiz} />
        <div className="ip-quiz-score" role="status">
          <p className="ip-quiz-score-value">{fillLabel(labels.score, { score, total })}</p>
          <button type="button" className="ip-btn" onClick={restart}>
            <RotateCcw size={15} aria-hidden /> {labels.retry}
          </button>
        </div>
      </figure>
    )
  }

  return (
    <figure
      className="ip-figure ip-quiz"
      data-state={checked ? (isRight ? 'right' : 'wrong') : 'open'}
    >
      <Head title={block.title} kind={labels.quiz} />
      {total > 1 ? (
        <div className="ip-quiz-progress" aria-hidden>
          <span style={{ width: `${((index + (checked ? 1 : 0)) / total) * 100}%` }} />
        </div>
      ) : null}
      <p className="ip-quiz-count">{fillLabel(labels.questionOf, { current: index + 1, total })}</p>
      <MathText as="p" className="ip-quiz-q" text={q.q} />
      <p className="ip-quiz-hint">{multiple ? labels.pickMany : labels.pickOne}</p>
      <div
        className="ip-choices"
        role={multiple ? 'group' : 'radiogroup'}
        aria-labelledby={`${uid}-q${index}`}
      >
        <span id={`${uid}-q${index}`} className="sr-only">
          {plainText(q.q)}
        </span>
        {q.choices.map((c, i) => {
          const isSel = selected.includes(i)
          const isAns = q.answer.includes(i)
          const state = checked
            ? isAns
              ? 'right'
              : isSel
                ? 'wrong'
                : 'idle'
            : isSel
              ? 'selected'
              : 'idle'
          return (
            <button
              key={i}
              type="button"
              role={multiple ? 'checkbox' : 'radio'}
              aria-checked={isSel}
              className="ip-choice"
              data-state={state}
              onClick={() => toggle(i)}
              disabled={checked}
            >
              <span className={cn('ip-choice-mark', multiple && 'is-square')} aria-hidden>
                {checked && isAns ? (
                  <Check size={13} strokeWidth={3} />
                ) : checked && isSel ? (
                  <X size={13} strokeWidth={3} />
                ) : null}
              </span>
              <MathText className="ip-choice-text" text={c} />
            </button>
          )
        })}
      </div>

      {checked ? (
        <div className="ip-quiz-feedback" role="status" data-right={isRight}>
          <p className="ip-quiz-verdict">
            {isRight ? <Check size={16} aria-hidden /> : <X size={16} aria-hidden />}
            {isRight ? labels.correct : labels.incorrect}
          </p>
          {q.explanation ? (
            <div className="ip-quiz-expl">
              <span className="ip-quiz-expl-label">{labels.explanation}</span>
              <PageMd md={q.explanation} />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="ip-quiz-actions">
        {!checked ? (
          <button
            type="button"
            className="ip-btn is-primary"
            onClick={check}
            disabled={!selected.length}
          >
            {labels.check}
          </button>
        ) : (
          <button type="button" className="ip-btn is-primary" onClick={next}>
            {index + 1 >= total ? labels.seeScore : labels.nextQuestion}
          </button>
        )}
      </div>
    </figure>
  )
}

// ── Flashcards ───────────────────────────────────────────────────────────────

function shuffled<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

export function FlashcardsBlockView({ block }: { block: FlashcardsBlock }) {
  const { labels } = usePageContext()
  const [order, setOrder] = useState(() => block.cards.map((_, i) => i))
  const [pos, setPos] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const total = order.length
  const card = block.cards[order[pos]!]!

  const go = useCallback(
    (delta: number) => {
      setFlipped(false)
      setPos((p) => (p + delta + total) % total)
    },
    [total],
  )

  return (
    <figure className="ip-figure ip-flash">
      <Head title={block.title} kind={labels.flashcards} />
      <button
        type="button"
        className="ip-flip"
        data-flipped={flipped}
        onClick={() => setFlipped((f) => !f)}
        aria-label={labels.flipCard}
        aria-pressed={flipped}
      >
        <span className="ip-flip-inner">
          <span className="ip-flip-face is-front" aria-hidden={flipped}>
            <MathText className="ip-flip-text" text={card.front} />
            <span className="ip-flip-tip">{labels.tapToFlip}</span>
          </span>
          <span className="ip-flip-face is-back" aria-hidden={!flipped}>
            <MathText className="ip-flip-text" text={card.back} />
          </span>
        </span>
      </button>
      <div className="ip-flash-nav">
        <button
          type="button"
          className="ip-icon-btn"
          onClick={() => go(-1)}
          aria-label={labels.previousCard}
          title={labels.previousCard}
        >
          <ChevronLeft size={18} />
        </button>
        <span className="ip-flash-count">
          {fillLabel(labels.cardOf, { current: pos + 1, total })}
        </span>
        <button
          type="button"
          className="ip-icon-btn"
          onClick={() => go(1)}
          aria-label={labels.nextCard}
          title={labels.nextCard}
        >
          <ChevronRight size={18} />
        </button>
        <button
          type="button"
          className="ip-btn is-ghost ip-flash-shuffle"
          onClick={() => {
            setOrder((o) => shuffled(o))
            setPos(0)
            setFlipped(false)
          }}
        >
          <Shuffle size={14} aria-hidden /> {labels.shuffle}
        </button>
      </div>
    </figure>
  )
}

// ── Exercise ─────────────────────────────────────────────────────────────────

export function ExerciseBlockView({ block }: { block: ExerciseBlock }) {
  const { labels } = usePageContext()
  const uid = useId()
  const [hint, setHint] = useState(false)
  const [solution, setSolution] = useState(false)
  return (
    <figure className="ip-figure ip-exercise">
      <Head title={block.title} kind={labels.exercise} />
      <PageMd md={block.statement} className="ip-exercise-statement" />
      {block.hint ? (
        <div className="ip-exercise-hint">
          {hint ? (
            <div id={`${uid}-hint`} className="ip-reveal" role="note">
              <span className="ip-reveal-label">
                <Lightbulb size={14} aria-hidden /> {labels.hint}
              </span>
              <PageMd md={block.hint} />
            </div>
          ) : (
            <button
              type="button"
              className="ip-btn is-ghost"
              onClick={() => setHint(true)}
              aria-expanded={false}
              aria-controls={`${uid}-hint`}
            >
              <Lightbulb size={14} aria-hidden /> {labels.showHint}
            </button>
          )}
        </div>
      ) : null}
      <div className="ip-exercise-solution">
        <button
          type="button"
          className="ip-btn is-primary"
          onClick={() => setSolution((s) => !s)}
          aria-expanded={solution}
          aria-controls={`${uid}-sol`}
        >
          {solution ? labels.hideSolution : labels.showSolution}
        </button>
        {solution ? (
          <div id={`${uid}-sol`} className="ip-reveal is-solution">
            <span className="ip-reveal-label">{labels.solution}</span>
            <PageMd md={block.solution} />
          </div>
        ) : null}
      </div>
    </figure>
  )
}

// ── Checklist ────────────────────────────────────────────────────────────────

function hashItems(items: string[]): string {
  let h = 5381
  for (const ch of items.join('\u0001')) h = ((h << 5) + h + ch.codePointAt(0)!) | 0
  return (h >>> 0).toString(36)
}

export function ChecklistBlockView({ block }: { block: ChecklistBlock }) {
  const { labels, storageScope } = usePageContext()
  const uid = useId()
  const storageKey = `memento:ip:${storageScope}:${hashItems(block.items)}`
  const [ticked, setTicked] = useState<boolean[]>(() => block.items.map(() => false))
  const loaded = useRef(false)

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as unknown
        if (Array.isArray(parsed) && parsed.length === block.items.length) {
          setTicked(parsed.map(Boolean))
        }
      }
    } catch {
      /* private mode / blocked storage: ticks just do not persist */
    }
    loaded.current = true
  }, [storageKey, block.items.length])

  const update = (next: boolean[]) => {
    setTicked(next)
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // private mode or blocked storage: ticks do not persist
    }
  }

  const done = ticked.filter(Boolean).length
  return (
    <figure className="ip-figure ip-checklist">
      <Head title={block.title} kind={labels.checklist} />
      <div className="ip-check-progress" aria-hidden>
        <span style={{ width: `${(done / block.items.length) * 100}%` }} />
      </div>
      <ul className="ip-check-list">
        {block.items.map((item, i) => (
          <li key={i}>
            <label className="ip-check" data-on={ticked[i]}>
              <input
                type="checkbox"
                checked={ticked[i] ?? false}
                onChange={() => update(ticked.map((v, j) => (j === i ? !v : v)))}
                id={`${uid}-${i}`}
              />
              <span className="ip-check-box" aria-hidden>
                <Check size={13} strokeWidth={3} />
              </span>
              <MathText className="ip-check-text" text={item} />
            </label>
          </li>
        ))}
      </ul>
      <div className="ip-check-foot">
        <span className="ip-check-count" role="status">
          {fillLabel(labels.checklistProgress, { done, total: block.items.length })}
        </span>
        <span className="ip-check-saved">{labels.savedHere}</span>
        {done > 0 ? (
          <button
            type="button"
            className="ip-btn is-ghost"
            onClick={() => update(block.items.map(() => false))}
          >
            {labels.clearChecks}
          </button>
        ) : null}
      </div>
    </figure>
  )
}

// ── Timeline ─────────────────────────────────────────────────────────────────

export function TimelineBlockView({ block }: { block: TimelineBlock }) {
  const { labels } = usePageContext()
  return (
    <figure className="ip-figure ip-timeline-fig">
      <Head title={block.title} kind={labels.timeline} />
      <ol className="ip-timeline">
        {block.items.map((it, i) => (
          <li key={i} className="ip-tl-item">
            <span className="ip-tl-dot" aria-hidden />
            {it.when ? <MathText className="ip-tl-when" text={it.when} /> : null}
            <MathText as="p" className="ip-tl-title" text={it.title} />
            {it.body ? <PageMd md={it.body} className="ip-tl-body" /> : null}
          </li>
        ))}
      </ol>
    </figure>
  )
}
