import type { ChartPayload, IntentId, InteractiveDemoV1 } from '@/lib/interactive-demo/types'
import type { CALLOUT_KINDS } from './constants'

type CalloutKind = (typeof CALLOUT_KINDS)[number]

export type PageHero = {
  /** Legacy (pages published before the article-style header) — no longer shown. */
  kicker?: string
  title: string
  subtitle?: string
  /** Legacy — no longer shown (the byline comes from the note's author and publication date). */
  meta?: string
}

type OverviewCard = {
  badge: string
  title: string
  body: string
  intent?: IntentId
}

export type PageOverview = {
  lead: string
  /** Optional: 2–4 key ideas. Absent when they would only restate the sections. */
  cards: OverviewCard[]
}

export type ProseBlock = { type: 'prose'; md: string }
export type FormulaBlock = { type: 'formula'; tex: string; caption?: string }
export type CalloutBlock = {
  type: 'callout'
  kind: CalloutKind
  title?: string
  md: string
}
export type DemoBlock = {
  type: 'demo'
  demo: InteractiveDemoV1
  caption?: string
}
export type ChartBlock = {
  type: 'chart'
  payload: ChartPayload
  caption?: string
}
export type StatsBlock = {
  type: 'stats'
  items: { value: string; label: string; intent?: IntentId }[]
}
export type TableBlock = {
  type: 'table'
  columns: string[]
  rows: string[][]
  caption?: string
}
export type ImageBlock = {
  type: 'image'
  src: string
  alt: string
  caption?: string
}

// ── Simulator block (plugin catalog + generic formula) ──────────────────────

/** Curated simulator from the plugin registry — AI only picks + presets. */
type CatalogSimRef = {
  simId: string
  title?: string
  preset?: Record<string, number>
  disclaimer?: string
}

export type GenericSimParam = {
  id: string
  symbol: string
  label: string
  min: number
  max: number
  step: number
  defaultValue: number
  unit?: string
  intent?: IntentId
}

export type GenericSimComputed = {
  id: string
  symbol: string
  label: string
  /** Safe math expression (see sim-eval) over params + previous computed. */
  expr: string
  unit?: string
  intent?: IntentId
}

export type GenericSimVisual =
  | { kind: 'gauges' }
  | { kind: 'bars' }
  | { kind: 'curve'; xParamId: string; expr: string; xLabel?: string; yLabel?: string }

/** Inline custom simulation — expressions validated by sim-eval (no eval). */
export type GenericFormulaSim = {
  simId: 'generic-formula'
  title: string
  intro?: string
  params: GenericSimParam[]
  computed: GenericSimComputed[]
  visual: GenericSimVisual
  disclaimer?: string
}

export type SimRef = CatalogSimRef | GenericFormulaSim

export type SimBlock = {
  type: 'sim'
  sim: SimRef
  caption?: string
}

/**
 * Step-by-step derivation (Symbolab/Khan style): equation states revealed
 * line by line with the transformation rule used at each step. Fully
 * generic — the LLM writes KaTeX + rules, the app renders; no drawing.
 */
export type DerivationStep = {
  /** KaTeX of the equation state at this step. */
  tex: string
  /** Transformation rule applied to reach this state (e.g. "separate the variables"). */
  rule?: string
  /** Narration for the Play/Step player (falls back to rule). */
  speak?: string
}

export type StepsBlock = {
  type: 'steps'
  title?: string
  steps: DerivationStep[]
  caption?: string
}

// ── Reader-interactive blocks (content comes from the note only) ───────────

export type QuizQuestion = {
  q: string
  choices: string[]
  /** Indices (0-based) of the correct choice(s). Several ⇒ multiple-choice question. */
  answer: number[]
  explanation?: string
}
export type QuizBlock = { type: 'quiz'; title?: string; questions: QuizQuestion[] }

export type Flashcard = { front: string; back: string }
export type FlashcardsBlock = { type: 'flashcards'; title?: string; cards: Flashcard[] }

/** Statement + a solution hidden behind a button. */
export type ExerciseBlock = {
  type: 'exercise'
  title?: string
  statement: string
  hint?: string
  solution: string
}

/** Items the reader can tick; ticks persist in the reader's browser. */
export type ChecklistBlock = { type: 'checklist'; title?: string; items: string[] }

export type TimelineItem = { when?: string; title: string; body?: string }
export type TimelineBlock = { type: 'timeline'; title?: string; items: TimelineItem[] }

export type PageBlock =
  | ProseBlock
  | FormulaBlock
  | CalloutBlock
  | DemoBlock
  | ChartBlock
  | StatsBlock
  | TableBlock
  | ImageBlock
  | SimBlock
  | StepsBlock
  | QuizBlock
  | FlashcardsBlock
  | ExerciseBlock
  | ChecklistBlock
  | TimelineBlock

export type PageSection = {
  id: string
  title: string
  blocks: PageBlock[]
}

export type PageSpecV1 = {
  schemaVersion: 1
  id: string
  lang: string
  hero: PageHero
  overview?: PageOverview
  sections: PageSection[]
  footer?: string
}

export type PageValidationIssue = {
  code: string
  path: string
  message: string
}

export type PageValidationResult =
  { ok: true; page: PageSpecV1 } | { ok: false; issues: PageValidationIssue[] }
