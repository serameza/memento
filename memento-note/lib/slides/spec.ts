/**
 * Slide deck format (version 2) and its normalization.
 *
 * The model writes every slide in full (no code-side filling). This module then checks the
 * draft against the source note: numbers on charts and figures must exist in the note, formulas
 * must parse, images must be the note's own. Anything that fails is rewritten into a plain text
 * slide or dropped, never invented.
 */
import katex from 'katex'
import { z } from 'zod'
import type { SourceImage } from '@/lib/ai/note-source'
import { resolveSlideTheme, type SlideThemeId } from './themes'
import type { SlideFix } from './fixes'

export interface TitleSlide {
  layout: 'title'
  title: string
  subtitle?: string
}
export interface SectionSlide {
  layout: 'section'
  title: string
  subtitle?: string
}
export interface PointsSlide {
  layout: 'points'
  title: string
  points: Array<{ text: string; detail?: string }>
}
export interface StatementSlide {
  layout: 'statement'
  title?: string
  statement: string
  support?: string
}
export interface ColumnsSlide {
  layout: 'columns'
  title: string
  columns: Array<{ heading: string; text: string }>
}
export interface CompareSlide {
  layout: 'compare'
  title: string
  left: { heading: string; points: string[] }
  right: { heading: string; points: string[] }
  verdict?: string
}
export interface StepsSlide {
  layout: 'steps'
  title: string
  steps: Array<{ label: string; text: string }>
}
export interface FiguresSlide {
  layout: 'figures'
  title: string
  figures: Array<{ value: string; label: string }>
  context?: string
}
export interface ChartSlide {
  layout: 'chart'
  title: string
  kind: 'bar' | 'line' | 'pie'
  unit?: string
  data: Array<{ label: string; value: number }>
  takeaway?: string
}
export interface TableSlide {
  layout: 'table'
  title: string
  headers: string[]
  rows: string[][]
}
export interface FormulaSlide {
  layout: 'formula'
  title: string
  formulas: Array<{ latex: string; meaning?: string }>
  explanation?: string
}
export interface ImageSlide {
  layout: 'image'
  title: string
  image: { url: string; alt?: string }
  caption?: string
  points?: string[]
}
export interface QuoteSlide {
  layout: 'quote'
  quote: string
  source?: string
}
export interface TakeawaysSlide {
  layout: 'takeaways'
  title: string
  points: string[]
}

export type Slide = (
  | TitleSlide
  | SectionSlide
  | PointsSlide
  | StatementSlide
  | ColumnsSlide
  | CompareSlide
  | StepsSlide
  | FiguresSlide
  | ChartSlide
  | TableSlide
  | FormulaSlide
  | ImageSlide
  | QuoteSlide
  | TakeawaysSlide
) & { notes?: string }

type SlideLayout = Slide['layout']

export interface Deck {
  version: 2
  title: string
  subtitle?: string
  theme: SlideThemeId
  /** BCP-47-ish language code of the deck text (used for number formatting and <html lang>) */
  lang: string
  slides: Slide[]
}

export const SLIDE_LAYOUTS: SlideLayout[] = [
  'title',
  'section',
  'points',
  'statement',
  'columns',
  'compare',
  'steps',
  'figures',
  'chart',
  'table',
  'formula',
  'image',
  'quote',
  'takeaways',
]

/** What the model must return. Deliberately loose: the strict work happens in `normalizeDeck`. */
export const deckDraftSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional().nullable(),
  slides: z.array(z.object({ layout: z.string() }).passthrough()).min(1),
})

type DeckDraft = z.infer<typeof deckDraftSchema>

// ── Text helpers ─────────────────────────────────────────────────────────────

function str(value: unknown, max: number): string {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value)
  if (typeof value !== 'string') return ''
  const text = value
    .replace(/\s+/g, ' ')
    .replace(/^[-•*]\s+/, '')
    .trim()
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[,;:.\s]+$/, '')}…`
}

function optStr(value: unknown, max: number): string | undefined {
  const s = str(value, max)
  return s || undefined
}

function strList(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  for (const item of value) {
    const s =
      typeof item === 'object' && item !== null
        ? str(
            (item as Record<string, unknown>).text ?? (item as Record<string, unknown>).title,
            maxLen,
          )
        : str(item, maxLen)
    if (s && !out.includes(s)) out.push(s)
    if (out.length >= maxItems) break
  }
  return out
}

function objList(value: unknown, max: number): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((v): v is Record<string, unknown> => typeof v === 'object' && v !== null)
    .slice(0, max)
}

// ── Source checks ────────────────────────────────────────────────────────────

/** Every number written in the source, parsed the way people write them (1 234,5 / 1,234.5 / 12%). */
export function sourceNumbers(text: string): number[] {
  const out: number[] = []
  for (const m of text.matchAll(/-?(?:\d{1,3}(?:[   ']\d{3})+|\d+)(?:[.,]\d+)*/g)) {
    const raw = m[0].replace(/[   ']/g, '')
    const candidates = new Set<number>()
    // "en 2024 120 personnes" also matches as one grouped number: keep the parts too.
    for (const part of m[0].split(/[   ']/)) {
      const n = Number(part.replace(',', '.'))
      if (part && Number.isFinite(n)) candidates.add(n)
    }
    const lastSep = Math.max(raw.lastIndexOf(','), raw.lastIndexOf('.'))
    if (lastSep === -1) candidates.add(Number(raw))
    else {
      const intPart = raw.slice(0, lastSep).replace(/[.,]/g, '')
      const frac = raw.slice(lastSep + 1)
      candidates.add(Number(`${intPart}.${frac}`))
      // "1,234" or "1.234" may also be a thousands separator
      if (frac.length === 3) candidates.add(Number(intPart + frac))
    }
    for (const n of candidates) if (Number.isFinite(n)) out.push(n)
  }
  return out
}

const SCALES = [1, 100, 0.01, 1000, 0.001, 1e6, 1e-6, 1e9, 1e-9]

export function isNumberInSource(value: number, numbers: number[]): boolean {
  if (!Number.isFinite(value)) return false
  return numbers.some((n) =>
    SCALES.some((k) => {
      const target = n * k
      return Math.abs(target - value) <= Math.max(1e-9, Math.abs(value) * 0.005)
    }),
  )
}

function firstNumber(text: string): number | null {
  const nums = sourceNumbers(text)
  return nums.length ? nums[0]! : null
}

export function isValidLatex(latex: string): boolean {
  if (!latex.trim()) return false
  try {
    katex.renderToString(latex, { throwOnError: true, displayMode: true, strict: 'ignore' })
    return true
  } catch {
    return false
  }
}

/**
 * `$…$` inline math in slide text, split from the surrounding prose. Same rule as Pandoc: the
 * opening `$` is followed by a non-space, the closing one preceded by a non-space and not
 * followed by a digit, so money ("$150 to reach $9,000") stays text.
 */
export function splitInlineMath(text: string): Array<{ math: boolean; text: string }> {
  const out: Array<{ math: boolean; text: string }> = []
  let last = 0
  for (const m of text.matchAll(/\$(?=[^\s$])([^$\n]{1,200}?)(?<=[^\s$\\])\$(?!\d)/g)) {
    if (m.index! > last) out.push({ math: false, text: text.slice(last, m.index) })
    out.push({ math: true, text: m[1]! })
    last = m.index! + m[0].length
  }
  if (last < text.length) out.push({ math: false, text: text.slice(last) })
  return out
}

export function hasInlineMath(text: string): boolean {
  return splitInlineMath(text).some((part) => part.math)
}

function wordsOf(text: string): string[] {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .split(/[^\p{L}\p{N}']+/u)
    .filter(Boolean)
}

/** A quotation is the note's own when most of its word pairs appear in the note. */
export function isQuoteInSource(quote: string, sourceText: string): boolean {
  const q = wordsOf(quote)
  if (q.length === 0) return false
  const src = wordsOf(sourceText)
  if (q.length < 3) return src.join(' ').includes(q.join(' '))
  const pairs = new Set(src.slice(1).map((w, i) => `${src[i]} ${w}`))
  const found = q.slice(1).filter((w, i) => pairs.has(`${q[i]} ${w}`)).length
  return found / (q.length - 1) >= 0.6
}

function cleanLatex(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value
    .trim()
    .replace(/^\$\$([\s\S]*)\$\$$/, '$1')
    .replace(/^\$([\s\S]*)\$$/, '$1')
    .replace(/^\\\[([\s\S]*)\\\]$/, '$1')
    .replace(/^\\\(([\s\S]*)\\\)$/, '$1')
    .trim()
}

// ── Normalization ────────────────────────────────────────────────────────────

interface NormalizeContext {
  /** Source text the deck was written from (for number checks) */
  sourceText: string
  images: SourceImage[]
  theme: SlideThemeId
  lang: string
  maxSlides: number
}

interface NormalizeResult {
  deck: Deck
  /** Corrections applied to the draft (logged on the agent action, shown to the user) */
  fixes: SlideFix[]
}

function pointsFrom(raw: Record<string, unknown>): Array<{ text: string; detail?: string }> {
  const list = Array.isArray(raw.points) ? raw.points : Array.isArray(raw.items) ? raw.items : []
  const out: Array<{ text: string; detail?: string }> = []
  for (const item of list) {
    if (typeof item === 'string') {
      const text = str(item, 180)
      if (text) out.push({ text })
    } else if (item && typeof item === 'object') {
      const o = item as Record<string, unknown>
      const text = str(o.text ?? o.title ?? o.point, 180)
      if (text) out.push({ text, detail: optStr(o.detail ?? o.description, 220) })
    }
    if (out.length >= 6) break
  }
  return out
}

function asPoints(title: string, points: string[], notes?: string): Slide | null {
  if (points.length < 2) return null
  return { layout: 'points', title, points: points.slice(0, 6).map((text) => ({ text })), notes }
}

function normalizeSlide(
  raw: Record<string, unknown>,
  ctx: NormalizeContext,
  numbers: number[],
  fixes: SlideFix[],
  index: number,
): Slide | null {
  const layout = String(raw.layout || raw.type || '').toLowerCase()
  const title = str(raw.title ?? raw.headline, 110)
  // Speaker notes are not on the slide: a long one costs nothing, a cut one reads badly.
  const notes = optStr(raw.notes ?? raw.speakerNotes ?? raw.speaker_notes ?? raw.note, 1200)
  const slide = index + 1

  switch (layout) {
    case 'title':
      return title ? { layout: 'title', title, subtitle: optStr(raw.subtitle, 160), notes } : null
    case 'section':
      return title ? { layout: 'section', title, subtitle: optStr(raw.subtitle, 160), notes } : null
    case 'points':
    case 'bullets': {
      const points = pointsFrom(raw)
      if (!title || points.length === 0) return null
      return { layout: 'points', title, points, notes }
    }
    case 'statement': {
      const statement = str(raw.statement ?? raw.text, 220)
      if (!statement) return null
      return {
        layout: 'statement',
        title: title || undefined,
        statement,
        support: optStr(raw.support, 260),
        notes,
      }
    }
    case 'columns':
    case 'cards': {
      const columns = objList(raw.columns ?? raw.cards, 4)
        .map((c) => ({
          heading: str(c.heading ?? c.title, 60),
          text: str(c.text ?? c.description, 220),
        }))
        .filter((c) => c.heading && c.text)
      if (!title || columns.length < 2)
        return asPoints(
          title,
          columns.map((c) => `${c.heading} : ${c.text}`),
          notes,
        )
      return { layout: 'columns', title, columns, notes }
    }
    case 'compare':
    case 'comparison': {
      const side = (v: unknown) => {
        const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
        return {
          heading: str(o.heading ?? o.title, 80),
          points: strList(o.points ?? o.items, 5, 220),
        }
      }
      const left = side(raw.left)
      const right = side(raw.right)
      if (!title || !left.heading || !right.heading || !left.points.length || !right.points.length)
        return null
      return { layout: 'compare', title, left, right, verdict: optStr(raw.verdict, 200), notes }
    }
    case 'steps':
    case 'timeline': {
      const steps = objList(raw.steps ?? raw.events, 6)
        .map((s) => ({
          label: str(s.label ?? s.date, 40),
          text: str(s.text ?? s.title ?? s.description, 160),
        }))
        .filter((s) => s.text)
      if (!title || steps.length < 2) return null
      return {
        layout: 'steps',
        title,
        steps: steps.map((s, i) => ({ ...s, label: s.label || String(i + 1) })),
        notes,
      }
    }
    case 'figures':
    case 'stats': {
      const all = objList(raw.figures ?? raw.stats, 4)
        .map((f) => ({ value: str(f.value, 18), label: str(f.label, 90) }))
        .filter((f) => f.value && f.label)
      const verified = all.filter((f) => {
        const n = firstNumber(f.value)
        return n === null ? f.value.length <= 12 : isNumberInSource(n, numbers)
      })
      if (verified.length < all.length)
        fixes.push({ code: 'figures_unverified', slide, count: all.length - verified.length })
      if (!title || verified.length === 0) return null
      return {
        layout: 'figures',
        title,
        figures: verified,
        context: optStr(raw.context, 200),
        notes,
      }
    }
    case 'chart': {
      const data = objList(raw.data, 10)
        .map((d) => ({
          label: str(d.label, 40),
          value:
            typeof d.value === 'number' ? d.value : Number(String(d.value ?? '').replace(',', '.')),
        }))
        .filter((d) => d.label && Number.isFinite(d.value))
      const unverified = data.filter((d) => !isNumberInSource(d.value, numbers))
      if (data.length < 2 || unverified.length > 0) {
        fixes.push({ code: data.length < 2 ? 'chart_too_few' : 'chart_unverified', slide })
        return null
      }
      const kindRaw = String(raw.kind ?? raw.chartType ?? 'bar').toLowerCase()
      const kind: ChartSlide['kind'] = kindRaw.includes('line')
        ? 'line'
        : kindRaw.includes('pie') || kindRaw.includes('donut')
          ? 'pie'
          : 'bar'
      return {
        layout: 'chart',
        title,
        kind,
        unit: optStr(raw.unit, 16),
        data,
        takeaway: optStr(raw.takeaway, 200),
        notes,
      }
    }
    case 'table': {
      const headers = strList(raw.headers, 6, 40)
      const rows = (Array.isArray(raw.rows) ? raw.rows : [])
        .filter(Array.isArray)
        .slice(0, 8)
        .map((row) => (row as unknown[]).slice(0, headers.length).map((c) => str(c, 80)))
        .filter((row) => row.some(Boolean))
        .map((row) => [...row, ...Array(Math.max(0, headers.length - row.length)).fill('')])
      if (!title || headers.length < 2 || rows.length === 0) return null
      return { layout: 'table', title, headers, rows, notes }
    }
    case 'formula':
    case 'equation': {
      const list = objList(raw.formulas ?? raw.equations, 3)
      const formulas = list
        .map((f) => ({ latex: cleanLatex(f.latex), meaning: optStr(f.meaning ?? f.label, 140) }))
        .filter((f) => isValidLatex(f.latex))
      if (formulas.length < list.length)
        fixes.push({ code: 'formula_invalid', slide, count: list.length - formulas.length })
      if (!title || formulas.length === 0) return null
      return {
        layout: 'formula',
        title,
        formulas,
        explanation: optStr(raw.explanation, 260),
        notes,
      }
    }
    case 'image': {
      const n = typeof raw.image === 'number' ? raw.image : Number(raw.image ?? raw.imageIndex)
      const img = ctx.images.find((i) => i.index === n)
      if (!img) {
        fixes.push({ code: 'image_unknown', slide })
        return asPoints(title, strList(raw.points, 4, 140), notes)
      }
      return {
        layout: 'image',
        title,
        image: { url: img.url, alt: img.alt || undefined },
        caption: optStr(raw.caption, 180),
        points: strList(raw.points, 4, 140),
        notes,
      }
    }
    case 'quote': {
      const quote = str(raw.quote ?? raw.text, 300).replace(/^[«“"„]\s*|\s*[»”"]$/g, '')
      if (!quote) return null
      // Words put in someone's mouth are not shown as theirs: kept as a plain statement.
      if (ctx.sourceText && !isQuoteInSource(quote, ctx.sourceText)) {
        fixes.push({ code: 'quote_unverified', slide })
        return { layout: 'statement', title: title || undefined, statement: str(quote, 220), notes }
      }
      return { layout: 'quote', quote, source: optStr(raw.source ?? raw.author, 80), notes }
    }
    case 'takeaways':
    case 'summary': {
      const points = strList(raw.points ?? raw.items, 5, 180)
      if (!title || points.length === 0) return null
      return { layout: 'takeaways', title, points, notes }
    }
    default: {
      fixes.push({ code: 'layout_unknown', slide, layout })
      const points = pointsFrom(raw)
      return title && points.length ? { layout: 'points', title, points, notes } : null
    }
  }
}

export function normalizeDeck(draft: DeckDraft, ctx: NormalizeContext): NormalizeResult {
  const fixes: SlideFix[] = []
  const numbers = sourceNumbers(ctx.sourceText)
  const title = str(draft.title, 110) || 'Presentation'
  let slides = draft.slides
    .map((raw, i) => normalizeSlide(raw as Record<string, unknown>, ctx, numbers, fixes, i))
    .filter((s): s is Slide => s !== null)

  // Only the first slide is a cover.
  slides = slides.filter((s, i) => s.layout !== 'title' || i === 0)
  if (slides[0]?.layout !== 'title') {
    slides.unshift({ layout: 'title', title, subtitle: optStr(draft.subtitle, 160) })
  }
  if (slides.length > ctx.maxSlides) {
    fixes.push({ code: 'slides_over_limit', count: slides.length - ctx.maxSlides })
    const last = slides[slides.length - 1]!
    slides =
      last.layout === 'takeaways'
        ? [...slides.slice(0, ctx.maxSlides - 1), last]
        : slides.slice(0, ctx.maxSlides)
  }

  return {
    deck: {
      version: 2,
      title,
      subtitle: optStr(draft.subtitle, 160),
      theme: ctx.theme,
      lang: ctx.lang,
      slides,
    },
    fixes,
  }
}

/** A deck has substance when at least two slides besides the cover carry content. */
export function deckHasSubstance(deck: Deck): boolean {
  return deck.slides.filter((s) => s.layout !== 'title' && s.layout !== 'section').length >= 2
}

// ── Older decks ──────────────────────────────────────────────────────────────

/**
 * Decks saved by the previous generator (`spec.slides[].type`) → version 2, so they can be
 * re-rendered, re-themed and exported with the current renderer.
 */
export function deckFromStored(spec: unknown, fallbackTitle = 'Presentation'): Deck | null {
  if (!spec || typeof spec !== 'object') return null
  const s = spec as Record<string, unknown>
  const theme = resolveSlideTheme(typeof s.theme === 'string' ? s.theme : null) ?? 'papier'
  const lang = typeof s.lang === 'string' ? s.lang : 'fr'
  if (s.version === 2 && Array.isArray(s.slides)) {
    return { ...(s as unknown as Deck), theme }
  }
  if (!Array.isArray(s.slides)) return null
  const fixes: SlideFix[] = []
  const slides = (s.slides as unknown[])
    .filter((raw): raw is Record<string, unknown> => !!raw && typeof raw === 'object')
    .map((raw, i) => {
      const layout = String(raw.type || raw.layout || '')
      if (layout === 'image' && typeof raw.url === 'string' && raw.url) {
        return {
          layout: 'image' as const,
          title: str(raw.title, 110),
          image: { url: raw.url },
          caption: optStr(raw.caption, 180),
          notes: optStr(raw.notes, 900),
        }
      }
      if (layout === 'chart') {
        // Old decks were never checked against their source: keep their values as they were.
        const data = objList(raw.data, 10)
          .map((d) => ({ label: str(d.label, 40), value: Number(d.value) }))
          .filter((d) => d.label && Number.isFinite(d.value))
        if (data.length < 2) return null
        const kindRaw = String(raw.chartType ?? 'bar')
        return {
          layout: 'chart' as const,
          title: str(raw.title, 110),
          kind:
            kindRaw === 'line'
              ? ('line' as const)
              : kindRaw === 'donut'
                ? ('pie' as const)
                : ('bar' as const),
          data,
          notes: optStr(raw.notes, 900),
        }
      }
      if (layout === 'stats') {
        const figures = objList(raw.stats, 4)
          .map((f) => ({ value: str(f.value, 18), label: str(f.label, 90) }))
          .filter((f) => f.value && f.label)
        return figures.length
          ? { layout: 'figures' as const, title: str(raw.title, 110), figures }
          : null
      }
      return normalizeSlide(
        raw,
        { sourceText: '', images: [], theme, lang, maxSlides: 99 },
        [],
        fixes,
        i,
      )
    })
    .filter((x): x is Slide => !!x)
  if (!slides.length) return null
  return {
    version: 2,
    title: str(s.title, 110) || fallbackTitle,
    theme,
    lang,
    slides,
  }
}
