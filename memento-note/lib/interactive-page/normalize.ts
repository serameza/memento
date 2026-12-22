/**
 * Deterministic repairs for LLM PageSpecV1 before Zod validation.
 *
 * RULE: this module fixes SHAPES (aliases, wrong types, delimiters). It never fills a hole with
 * stock content — a block, a section, a chart that cannot be repaired from what the model really
 * wrote is DROPPED. (An earlier version padded charts with [1, 2, 3] and cards with copies of the
 * lead: readers saw fake data.)
 */

import { normalizeInteractiveDemoCandidate } from '@/lib/interactive-demo/normalize'
import { normalizeChartPayload } from '@/lib/interactive-demo/normalize'
import { INTENT_IDS } from '@/lib/interactive-demo/constants'
import { CALLOUT_KINDS, INTERACTIVE_PAGE_CAPS, LEARNING_CAPS, STEPS_CAPS } from './constants'
import { normalizeMathDelimiters } from './math-text'

const CALLOUT_SET = new Set<string>(CALLOUT_KINDS)
const INTENT_SET = new Set<string>(INTENT_IDS)

const CALLOUT_ALIASES: Record<string, string> = {
  definition: 'definition',
  def: 'definition',
  warning: 'warning',
  warn: 'warning',
  danger: 'warning',
  alert: 'warning',
  tip: 'tip',
  hint: 'tip',
  advice: 'tip',
  note: 'note',
  info: 'note',
  remark: 'note',
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function asString(v: unknown): string | undefined {
  if (typeof v === 'string' && v.trim()) return v.trim()
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return undefined
}

function asIntent(v: unknown): string | undefined {
  return typeof v === 'string' && INTENT_SET.has(v) ? v : undefined
}

function slugId(title: string, fallback: string): string {
  const s = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return s ? `page.${s}` : fallback
}

function pickMd(obj: Record<string, unknown>): string | undefined {
  return (
    asString(obj.md) ||
    asString(obj.content) ||
    asString(obj.text) ||
    asString(obj.body) ||
    asString(obj.html) ||
    asString(obj.markdown)
  )
}

/** « $$U = RI$$ » / « \[U = RI\] » → « U = RI » (the formula block adds its own delimiters). */
function stripTexDelimiters(tex: string): string {
  let t = tex.trim()
  const m =
    t.match(/^\$\$?([\s\S]+?)\$\$?$/) ||
    t.match(/^\\\[([\s\S]+?)\\\]$/) ||
    t.match(/^\\\(([\s\S]+?)\\\)$/)
  if (m) t = m[1]!.trim()
  return t
}

function pickTex(obj: Record<string, unknown>): string | undefined {
  const raw =
    asString(obj.tex) ||
    asString(obj.latex) ||
    asString(obj.formula) ||
    asString(obj.math) ||
    asString(obj.equation)
  return raw ? stripTexDelimiters(raw) : undefined
}

function normalizeCalloutKind(v: unknown): string {
  if (typeof v !== 'string') return 'note'
  const key = v.trim().toLowerCase()
  const mapped = CALLOUT_ALIASES[key] || key
  return CALLOUT_SET.has(mapped) ? mapped : 'note'
}

/** Strings from ["a","b"] or [{text:"a"}, {label:"b"}] — items without text are skipped. */
function stringList(raw: unknown, keys = ['text', 'label', 'title', 'name', 'value']): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const it of raw) {
    const direct = asString(it)
    if (direct) {
      out.push(direct)
      continue
    }
    const rec = asRecord(it)
    if (!rec) continue
    for (const k of keys) {
      const v = asString(rec[k])
      if (v) {
        out.push(v)
        break
      }
    }
  }
  return out
}

/** Index of the right answer(s) whatever the model called them: 2, [0,2], "B", "the text". */
function readAnswerIndices(
  q: Record<string, unknown>,
  choices: { text: string; correct?: boolean }[],
): number[] {
  const flagged = choices.map((c, i) => (c.correct ? i : -1)).filter((i) => i >= 0)
  if (flagged.length) return flagged
  const raw =
    q.answer ?? q.answers ?? q.correct ?? q.correctIndex ?? q.answerIndex ?? q.correctAnswer
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw]
  const out: number[] = []
  for (const item of list) {
    if (typeof item === 'number' && Number.isInteger(item)) {
      out.push(item)
    } else if (typeof item === 'string') {
      const t = item.trim()
      if (/^[A-Ea-e]$/.test(t)) out.push(t.toUpperCase().charCodeAt(0) - 65)
      else if (/^\d+$/.test(t)) out.push(Number(t))
      else {
        const idx = choices.findIndex((c) => c.text.trim().toLowerCase() === t.toLowerCase())
        if (idx >= 0) out.push(idx)
      }
    }
  }
  return [...new Set(out)]
}

function normalizeQuiz(obj: Record<string, unknown>): Record<string, unknown> | null {
  const rawQs = Array.isArray(obj.questions)
    ? obj.questions
    : Array.isArray(obj.items)
      ? obj.items
      : []
  const questions: Record<string, unknown>[] = []
  for (const rq of rawQs) {
    const q = asRecord(rq)
    if (!q) continue
    const text = asString(q.q) || asString(q.question) || asString(q.prompt) || asString(q.text)
    const rawChoices = Array.isArray(q.choices)
      ? q.choices
      : Array.isArray(q.options)
        ? q.options
        : Array.isArray(q.answers) && !q.answer
          ? q.answers
          : []
    const choices: { text: string; correct?: boolean }[] = []
    for (const c of rawChoices) {
      const rec = asRecord(c)
      const t =
        asString(c) ||
        (rec ? asString(rec.text) || asString(rec.label) || asString(rec.choice) : undefined)
      if (t)
        choices.push({
          text: t,
          correct: rec ? rec.correct === true || rec.isCorrect === true : undefined,
        })
    }
    if (!text || choices.length < LEARNING_CAPS.minChoices) continue
    const answer = readAnswerIndices(q, choices)
    if (answer.length === 0 || answer.some((i) => i < 0 || i >= choices.length)) continue
    const explanation = asString(q.explanation) || asString(q.why) || asString(q.rationale)
    questions.push({
      q: text,
      choices: choices.slice(0, LEARNING_CAPS.maxChoices).map((c) => c.text),
      answer: answer.filter((i) => i < LEARNING_CAPS.maxChoices),
      ...(explanation ? { explanation } : {}),
    })
  }
  if (!questions.length) return null
  const out: Record<string, unknown> = {
    type: 'quiz',
    questions: questions.slice(0, LEARNING_CAPS.maxQuestions),
  }
  const title = asString(obj.title)
  if (title) out.title = title
  return out
}

function normalizeFlashcards(obj: Record<string, unknown>): Record<string, unknown> | null {
  const raw = Array.isArray(obj.cards)
    ? obj.cards
    : Array.isArray(obj.flashcards)
      ? obj.flashcards
      : Array.isArray(obj.items)
        ? obj.items
        : []
  const cards: { front: string; back: string }[] = []
  const seen = new Set<string>()
  for (const rc of raw) {
    const c = asRecord(rc)
    if (!c) continue
    const front = asString(c.front) || asString(c.term) || asString(c.question) || asString(c.q)
    const back = asString(c.back) || asString(c.definition) || asString(c.answer) || asString(c.a)
    if (!front || !back) continue
    const key = front.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    cards.push({ front, back })
  }
  if (cards.length < LEARNING_CAPS.minCards) return null
  const out: Record<string, unknown> = {
    type: 'flashcards',
    cards: cards.slice(0, LEARNING_CAPS.maxCards),
  }
  const title = asString(obj.title)
  if (title) out.title = title
  return out
}

function normalizeExercise(obj: Record<string, unknown>): Record<string, unknown> | null {
  const statement =
    asString(obj.statement) ||
    asString(obj.question) ||
    asString(obj.prompt) ||
    asString(obj.problem) ||
    asString(obj.text)
  const solution = asString(obj.solution) || asString(obj.answer) || asString(obj.correction)
  if (!statement || !solution) return null
  const out: Record<string, unknown> = { type: 'exercise', statement, solution }
  const title = asString(obj.title)
  if (title) out.title = title
  const hint = asString(obj.hint)
  if (hint) out.hint = hint
  return out
}

function normalizeChecklist(obj: Record<string, unknown>): Record<string, unknown> | null {
  const items = [...new Set(stringList(obj.items ?? obj.tasks ?? obj.steps))]
  if (items.length < LEARNING_CAPS.minChecklistItems) return null
  const out: Record<string, unknown> = {
    type: 'checklist',
    items: items.slice(0, LEARNING_CAPS.maxChecklistItems),
  }
  const title = asString(obj.title)
  if (title) out.title = title
  return out
}

function normalizeTimeline(obj: Record<string, unknown>): Record<string, unknown> | null {
  const raw = Array.isArray(obj.items)
    ? obj.items
    : Array.isArray(obj.events)
      ? obj.events
      : Array.isArray(obj.steps)
        ? obj.steps
        : []
  const items: Record<string, unknown>[] = []
  for (const ri of raw) {
    const r = asRecord(ri)
    if (!r) {
      const t = asString(ri)
      if (t) items.push({ title: t })
      continue
    }
    const title = asString(r.title) || asString(r.label) || asString(r.event) || asString(r.name)
    if (!title) continue
    const when = asString(r.when) || asString(r.date) || asString(r.time) || asString(r.period)
    const body =
      asString(r.body) || asString(r.description) || asString(r.text) || asString(r.detail)
    items.push({ ...(when ? { when } : {}), title, ...(body ? { body } : {}) })
  }
  if (items.length < LEARNING_CAPS.minTimelineItems) return null
  const out: Record<string, unknown> = {
    type: 'timeline',
    items: items.slice(0, LEARNING_CAPS.maxTimelineItems),
  }
  const title = asString(obj.title)
  if (title) out.title = title
  return out
}

function normalizeBlock(raw: unknown): Record<string, unknown> | null {
  const obj = asRecord(raw)
  if (!obj) return null
  const type = asString(obj.type)?.toLowerCase()
  if (!type) return null

  if (type === 'prose' || type === 'text' || type === 'markdown' || type === 'paragraph') {
    const md = pickMd(obj)
    if (!md) return null
    return { type: 'prose', md }
  }

  if (type === 'formula' || type === 'math' || type === 'equation' || type === 'katex') {
    const tex = pickTex(obj)
    if (!tex) return null
    const out: Record<string, unknown> = { type: 'formula', tex }
    const caption = asString(obj.caption)
    if (caption) out.caption = caption
    return out
  }

  if (type === 'callout' || type === 'aside' || type === 'box') {
    const md = pickMd(obj)
    if (!md) return null
    const title = asString(obj.title) || asString(obj.heading)
    return {
      type: 'callout',
      kind: normalizeCalloutKind(obj.kind || obj.variant || obj.style),
      ...(title ? { title } : {}),
      md,
    }
  }

  if (type === 'demo' || type === 'interactive' || type === 'animation') {
    const nested = obj.demo ?? obj.spec ?? obj.interactiveDemo
    if (!nested) return null
    const normalized = normalizeInteractiveDemoCandidate(nested)
    if (!normalized) return null
    const out: Record<string, unknown> = { type: 'demo', demo: normalized }
    const caption = asString(obj.caption)
    if (caption) out.caption = caption
    return out
  }

  if (type === 'chart' || type === 'graph') {
    const payload = asRecord(obj.payload) || asRecord(obj.chart) || obj
    const chart = normalizeChartPayload(obj, payload)
    if (!chart) return null
    const out: Record<string, unknown> = { type: 'chart', payload: chart }
    const caption = asString(obj.caption)
    if (caption) out.caption = caption
    return out
  }

  if (type === 'stats' || type === 'metrics' || type === 'kpis') {
    const items = Array.isArray(obj.items) ? obj.items : Array.isArray(obj.stats) ? obj.stats : null
    if (!items) return null
    const cleaned: Record<string, unknown>[] = []
    for (const it of items) {
      const r = asRecord(it)
      if (!r) continue
      const value = asString(r.value) || asString(r.v)
      const label = asString(r.label) || asString(r.name)
      if (!value || !label) continue
      const intent = asIntent(r.intent)
      cleaned.push({ value, label, ...(intent ? { intent } : {}) })
    }
    if (cleaned.length < INTERACTIVE_PAGE_CAPS.minStatsItems) return null
    return { type: 'stats', items: cleaned.slice(0, INTERACTIVE_PAGE_CAPS.maxStatsItems) }
  }

  if (type === 'table') {
    const columns = Array.isArray(obj.columns) ? obj.columns.map((c) => asString(c) ?? '') : []
    if (!columns.length || columns.some((c) => !c)) return null
    const rawRows = Array.isArray(obj.rows) ? obj.rows : []
    const rows: string[][] = []
    for (const r of rawRows) {
      if (!Array.isArray(r)) continue
      const cells = r.map((c) => (c === null || c === undefined ? '' : String(c)))
      if (cells.length > columns.length && cells.slice(columns.length).some((c) => c.trim()))
        return null
      while (cells.length < columns.length) cells.push('')
      rows.push(cells.slice(0, columns.length))
    }
    if (!rows.length) return null
    const out: Record<string, unknown> = { type: 'table', columns, rows }
    const caption = asString(obj.caption)
    if (caption) out.caption = caption
    return out
  }

  if (type === 'image' || type === 'img' || type === 'figure') {
    const src = asString(obj.src) || asString(obj.url)
    if (!src) return null
    const alt = asString(obj.alt) || asString(obj.caption) || asString(obj.title) || 'Image'
    const out: Record<string, unknown> = { type: 'image', src, alt }
    const caption = asString(obj.caption)
    if (caption) out.caption = caption
    return out
  }

  if (type === 'sim' || type === 'simulation' || type === 'slider' || type === 'interactive-sim') {
    const sim = asRecord(obj.sim) || asRecord(obj.simulator) || obj
    const simId = asString(sim.simId) || asString(sim.simulator) || asString(sim.id)
    if (!simId) return null
    const out: Record<string, unknown> = { type: 'sim', sim: { ...sim, simId } }
    const caption = asString(obj.caption)
    if (caption) out.caption = caption
    return out
  }

  if (
    type === 'steps' ||
    type === 'derivation' ||
    type === 'walkthrough' ||
    type === 'solution' ||
    type === 'proof'
  ) {
    const rawSteps = Array.isArray(obj.steps) ? obj.steps : []
    const steps = rawSteps
      .map((st) => {
        const r = asRecord(st)
        if (!r) return null
        const texRaw =
          asString(r.tex) || asString(r.latex) || asString(r.equation) || asString(r.math)
        if (!texRaw) return null
        const out: Record<string, unknown> = { tex: stripTexDelimiters(texRaw) }
        const rule =
          asString(r.rule) || asString(r.transform) || asString(r.action) || asString(r.operation)
        const speak = asString(r.speak) || asString(r.note) || asString(r.comment)
        if (rule) out.rule = rule
        if (speak) out.speak = speak
        return out
      })
      .filter(Boolean)
    if (steps.length < STEPS_CAPS.minSteps) return null
    const out: Record<string, unknown> = {
      type: 'steps',
      steps: steps.slice(0, STEPS_CAPS.maxSteps),
    }
    const title = asString(obj.title)
    if (title) out.title = title
    const caption = asString(obj.caption)
    if (caption) out.caption = caption
    return out
  }

  if (type === 'quiz' || type === 'qcm' || type === 'mcq') return normalizeQuiz(obj)
  if (type === 'flashcards' || type === 'flashcard' || type === 'cards')
    return normalizeFlashcards(obj)
  if (type === 'exercise' || type === 'exercice' || type === 'practice')
    return normalizeExercise(obj)
  if (type === 'checklist' || type === 'todo' || type === 'tasks') return normalizeChecklist(obj)
  if (type === 'timeline' || type === 'chronology') return normalizeTimeline(obj)

  return null
}

function normalizeSection(raw: unknown, index: number): Record<string, unknown> | null {
  const obj = asRecord(raw)
  if (!obj) return null
  const title = asString(obj.title) || asString(obj.heading)
  if (!title) return null
  const id = asString(obj.id) || `s${index + 1}`
  const blocksRaw = Array.isArray(obj.blocks)
    ? obj.blocks
    : Array.isArray(obj.content)
      ? obj.content
      : []
  const blocks = blocksRaw
    .map((b) => normalizeBlock(b))
    .filter(Boolean)
    .slice(0, INTERACTIVE_PAGE_CAPS.maxBlocksPerSection) as Record<string, unknown>[]
  // A section with nothing real in it is dropped (never filled with its own title).
  if (!blocks.length) return null
  return { id, title, blocks }
}

/** Keys holding code/identifiers rather than reader-facing text. */
const NON_HUMAN_KEYS = new Set([
  'id',
  'type',
  'kind',
  'simId',
  'expr',
  'tex',
  'xParamId',
  'src',
  'intent',
  'lang',
  'symbol',
  'schemaVersion',
  'chartType',
  'style',
  'scope',
  'pattern',
  'transition',
  'from',
  'to',
])

/** \\Omega (doubled by a model that escaped twice) → \Omega. A KaTeX line break is followed by a space, never a letter. */
export function collapseDoubleBackslashes(s: string): string {
  return s.replace(/\\\\(?=[A-Za-z,;:!%])/g, '\\')
}

/** Every string of the tree except identifiers/URLs; TeX fields get the backslash fix only. */
function mapAllStrings(value: unknown, human: (s: string) => string, key = ''): unknown {
  if (typeof value === 'string') {
    if (key === 'tex' || key === 'symbol' || key === 'expr') return collapseDoubleBackslashes(value)
    return NON_HUMAN_KEYS.has(key) ? value : human(value)
  }
  if (Array.isArray(value)) return value.map((v) => mapAllStrings(v, human, key))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = mapAllStrings(v, human, k)
    return out
  }
  return value
}

type NormalizeOptions = {
  /** Title of the note, used when the model gave no usable hero title. */
  fallbackTitle?: string
}

/**
 * Best-effort normalize of an LLM page candidate.
 * Returns a plain object ready for validateInteractivePage (or null when nothing usable remains).
 */
export function normalizeInteractivePageCandidate(
  input: unknown,
  lang = 'fr',
  opts: NormalizeOptions = {},
): Record<string, unknown> | null {
  const root = asRecord(input)
  if (!root) return null

  const heroIn = asRecord(root.hero) || {}
  const title = asString(heroIn.title) || asString(root.title) || opts.fallbackTitle
  if (!title) return null

  const hero: Record<string, unknown> = { title }
  const subtitle = asString(heroIn.subtitle) || asString(root.subtitle)
  if (subtitle) hero.subtitle = subtitle

  let overview: Record<string, unknown> | undefined
  const overviewIn = asRecord(root.overview)
  if (overviewIn) {
    const lead =
      asString(overviewIn.lead) || asString(overviewIn.summary) || asString(overviewIn.text)
    const cardsRaw = Array.isArray(overviewIn.cards) ? overviewIn.cards : []
    const cards: Record<string, unknown>[] = []
    for (const c of cardsRaw) {
      const r = asRecord(c)
      if (!r) continue
      const cTitle = asString(r.title)
      const body = asString(r.body) || asString(r.text) || asString(r.md)
      const badge = asString(r.badge) || asString(r.label)
      if (!cTitle || !body || !badge) continue
      const intent = asIntent(r.intent)
      cards.push({ badge, title: cTitle, body, ...(intent ? { intent } : {}) })
    }
    // Fewer than two real cards: show none rather than pad.
    const keptCards =
      cards.length >= INTERACTIVE_PAGE_CAPS.minOverviewCards
        ? cards.slice(0, INTERACTIVE_PAGE_CAPS.maxOverviewCards)
        : []
    if (lead) overview = { lead, cards: keptCards }
  }

  const sectionsRaw = Array.isArray(root.sections) ? root.sections : []
  let sections = sectionsRaw.map((s, i) => normalizeSection(s, i)).filter(Boolean) as Record<
    string,
    unknown
  >[]

  // Cap demos per page (speed + reliability)
  let demoCount = 0
  sections = sections
    .map((sec) => {
      const blocks = (sec.blocks as Record<string, unknown>[]).filter((b) => {
        if (b.type !== 'demo') return true
        demoCount += 1
        return demoCount <= 3
      })
      return { ...sec, blocks }
    })
    .filter((sec) => (sec.blocks as unknown[]).length > 0)

  sections = sections.slice(0, 6).map((sec, i) => ({ ...sec, id: `s${i + 1}` }))
  if (!sections.length) return null

  const out: Record<string, unknown> = {
    schemaVersion: 1,
    id: asString(root.id) || slugId(title, 'page.generated'),
    lang: asString(root.lang) || lang,
    hero,
    sections,
  }
  if (overview) out.overview = overview
  const footer = asString(root.footer)
  if (footer) out.footer = footer
  return mapAllStrings(out, (s) => normalizeMathDelimiters(collapseDoubleBackslashes(s))) as Record<
    string,
    unknown
  >
}

/** One section from the model (the per-section generation call), shape-repaired like a full page. */
export function normalizeSectionCandidate(input: unknown): Record<string, unknown> | null {
  const sec = normalizeSection(input, 0)
  if (!sec) return null
  return mapAllStrings(sec, (s) => normalizeMathDelimiters(collapseDoubleBackslashes(s))) as Record<
    string,
    unknown
  >
}
