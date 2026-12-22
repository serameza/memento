/**
 * Semantic clean-up of a page that has passed the shape validation. Pure, deterministic,
 * and applied (1) when a page is generated, before the author previews it, and (2) when a
 * page is rendered, so pages published by earlier versions benefit too.
 *
 *  - « steps » blocks that are not equation derivations (timelines written in \text{…}) become
 *    timeline blocks;
 *  - a figure appears in a stats block ONCE per page (the model, which writes each section
 *    without seeing the others, loves to repeat « 40 % »);
 *  - paragraphs that repeat earlier ones are dropped; overview cards that merely restate the
 *    sections are dropped (the lead stays);
 *  - demos whose scenes cannot be made readable are dropped; the fake charts of the first
 *    version (series [1, 2, 3]) are dropped.
 *
 * It only REMOVES or CONVERTS what the model wrote. It never adds content.
 */

import { repairDemoScenes } from '@/lib/interactive-demo/scene-check'
import { validateInteractiveDemo } from '@/lib/interactive-demo/validate'
import type { ChartPayload } from '@/lib/interactive-demo/types'
import { INTERACTIVE_PAGE_CAPS, LEARNING_CAPS } from './constants'
import { latexToPlain, plainText } from './math-text'
import type {
  PageBlock,
  PageSection,
  PageSpecV1,
  QuizBlock,
  StepsBlock,
  TimelineBlock,
} from './types'

// ── Text similarity ──────────────────────────────────────────────────────────

function tokens(text: string): Set<string> {
  return new Set(
    plainText(text)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[*_`#>~[\]()]/g, ' ')
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2),
  )
}

/** Dice coefficient on content words — 1 = same words, 0 = nothing in common. */
function similarity(a: string, b: string): number {
  const A = tokens(a)
  const B = tokens(b)
  if (A.size === 0 || B.size === 0) return 0
  let common = 0
  for (const w of A) if (B.has(w)) common++
  return (2 * common) / (A.size + B.size)
}

const SENTENCE_SPLIT = /(?<=[.!?。؟])\s+/

function sentencesOf(text: string): string[] {
  return plainText(text)
    .split(SENTENCE_SPLIT)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25)
}

// ── Steps misuse ─────────────────────────────────────────────────────────────

const RELATION_RE =
  /=|\\approx|\\Rightarrow|\\Leftrightarrow|\\leq?|\\geq?|\\neq|\\equiv|\\sim|\\propto|[<>]/

const MATH_WORDS = new Set(['sin', 'cos', 'tan', 'log', 'exp', 'lim', 'max', 'min', 'det'])

/**
 * Share (0–1) of a TeX string that is natural-language words (≥ 3 letters, \\text{…} contents
 * included, variables and operators excluded). « U = R \\times I » → 0; « J{=}3 : \\text{SMS de rappel} » → ~0.5.
 */
function texTextShare(tex: string): number {
  let t = tex
  for (let i = 0; i < 3; i++) {
    t = t.replace(/\\(?:text|textbf|textit|mathrm|operatorname)\s*\{([^{}]*)\}/g, ' $1 ')
  }
  t = t.replace(/\\[A-Za-z]+/g, ' ').replace(/[{}\\\s]/g, (c) => (/\s/.test(c) ? ' ' : ''))
  const total = t.replace(/\s+/g, '').length
  if (total === 0) return 0
  let wordChars = 0
  for (const m of t.matchAll(/\p{L}{3,}/gu))
    if (!MATH_WORDS.has(m[0].toLowerCase())) wordChars += m[0].length
  return Math.min(1, wordChars / total)
}

/** A derivation is a chain of EQUATIONS. Steps written mostly in words are a list in disguise. */
export function isStepsMisuse(block: StepsBlock): boolean {
  const n = block.steps.length
  if (n === 0) return true
  const textual = block.steps.filter((s) => texTextShare(s.tex) > 0.35).length
  const withRelation = block.steps.filter(
    (s) => RELATION_RE.test(s.tex) && texTextShare(s.tex) <= 0.35,
  ).length
  return textual / n >= 0.34 || withRelation / n < 0.6
}

/** The same steps as an ordered timeline (title = the step as readable text, body = its explanation). */
export function stepsToTimeline(block: StepsBlock): TimelineBlock | null {
  const items = block.steps
    .map((s) => {
      const title = latexToPlain(s.tex).trim()
      const extra = (s.speak || s.rule || '').trim()
      return {
        title,
        ...(extra && similarity(extra, title) < 0.9 ? { body: extra } : {}),
      }
    })
    .filter((it) => it.title.length > 0)
  if (items.length < 2) return null
  return { type: 'timeline', ...(block.title ? { title: block.title } : {}), items }
}

// ── Legacy fake data ─────────────────────────────────────────────────────────

/** The placeholder the first version put in place of an unreadable chart. */
export function isLegacyFakeChart(payload: ChartPayload): boolean {
  return (
    payload.series.length === 1 &&
    payload.series[0]!.id === 's1' &&
    !payload.series[0]!.label &&
    payload.series[0]!.values.length === 3 &&
    payload.series[0]!.values.join() === '1,2,3'
  )
}

function demoHasFakeChart(block: Extract<PageBlock, { type: 'demo' }>): boolean {
  const panels = [
    ...block.demo.scene.panels,
    ...block.demo.acts.flatMap((a) => a.scene?.panels ?? []),
  ]
  return panels.some((p) => p.type === 'chart' && isLegacyFakeChart(p.payload))
}

// ── Stats ────────────────────────────────────────────────────────────────────

function statKey(value: string): string {
  return plainText(value)
    .toLowerCase()
    .replace(/[\s  ]/g, '')
    .replace(',', '.')
}

// ── Lists said twice ─────────────────────────────────────────────────────────

/** The entries of a list-like block (checklist, timeline, table first column, flashcard fronts). */
function listItems(b: PageBlock): string[] | null {
  if (b.type === 'checklist') return b.items
  if (b.type === 'timeline') return b.items.map((i) => i.title)
  if (b.type === 'table') return b.rows.map((r) => r[0] ?? '').filter(Boolean)
  return null
}

/** True when most entries of `items` already appear (about the same words) in `earlier`. */
export function listRepeats(items: string[], earlier: string[]): boolean {
  if (items.length < 2 || earlier.length < 2) return false
  const hit = items.filter((it) => earlier.some((e) => similarity(it, e) >= 0.6)).length
  return hit / items.length >= 0.6
}

// ── Main ─────────────────────────────────────────────────────────────────────

type FinalizeReport = {
  stepsConverted: number
  stepsDropped: number
  statsDropped: number
  paragraphsDropped: number
  cardsDropped: number
  demosDropped: number
  demosRepaired: number
  blocksDropped: number
}

type FinalizeResult = { page: PageSpecV1; report: FinalizeReport }

export function finalizeInteractivePage(input: PageSpecV1): FinalizeResult {
  const report: FinalizeReport = {
    stepsConverted: 0,
    stepsDropped: 0,
    statsDropped: 0,
    paragraphsDropped: 0,
    cardsDropped: 0,
    demosDropped: 0,
    demosRepaired: 0,
    blocksDropped: 0,
  }

  const seenSentences: string[] = []
  const seenStats = new Set<string>()

  // Figures a chart already shows: repeating them as stat cards adds nothing.
  const chartNumbers = new Set<number>()
  const addChart = (p: ChartPayload) =>
    p.series.forEach((s) => s.values.forEach((v) => chartNumbers.add(v)))
  for (const sec of input.sections) {
    for (const b of sec.blocks) {
      if (b.type === 'chart') addChart(b.payload)
      if (b.type === 'demo') {
        for (const pn of [
          ...b.demo.scene.panels,
          ...b.demo.acts.flatMap((a) => a.scene?.panels ?? []),
        ]) {
          if (pn.type === 'chart') addChart(pn.payload)
        }
      }
    }
  }
  const statShownByChart = (value: string): boolean => {
    const nums =
      value
        .replace(/(\d),(\d)/g, '$1.$2')
        .match(/\d+(?:\.\d+)?/g)
        ?.map(Number) ?? []
    return nums.length > 0 && nums.every((n) => chartNumbers.has(n))
  }
  const remember = (text: string) => {
    for (const s of sentencesOf(text)) seenSentences.push(s)
  }
  /** Fraction of a text's long sentences already said earlier on the page. */
  const repeatedShare = (text: string): number => {
    const ss = sentencesOf(text)
    if (ss.length === 0) return 0
    const dup = ss.filter((s) => seenSentences.some((p) => similarity(s, p) >= 0.78)).length
    return dup / ss.length
  }
  /** Drop repeated paragraphs of a markdown field; returns the rest (or null). */
  const dedupeMd = (md: string): string | null => {
    const paras = md.split(/\n{2,}/)
    const kept: string[] = []
    for (const p of paras) {
      const isStructured = /^\s*([-*+]|\d+[.)])\s/.test(p) || /^\s*\|/.test(p)
      if (!isStructured && repeatedShare(p) >= 0.6) {
        report.paragraphsDropped++
        continue
      }
      kept.push(p)
      remember(p)
    }
    return kept.length ? kept.join('\n\n') : null
  }

  // What the overview already said is not repeated by the sections.
  if (input.overview) remember(input.overview.lead)

  const seenLists: string[][] = []
  const sections: PageSection[] = []
  for (const section of input.sections) {
    const blocks: PageBlock[] = []
    for (const block of section.blocks) {
      let b: PageBlock | null = block

      if (b.type === 'steps' && isStepsMisuse(b)) {
        const tl = stepsToTimeline(b)
        if (tl) {
          report.stepsConverted++
          b = tl
        } else {
          report.stepsDropped++
          b = null
        }
      }

      if (b && b.type === 'chart' && isLegacyFakeChart(b.payload)) {
        report.blocksDropped++
        b = null
      }

      if (b && b.type === 'demo') {
        if (demoHasFakeChart(b)) {
          report.demosDropped++
          b = null
        } else {
          const valid = validateInteractiveDemo(b.demo)
          const repaired = valid.ok ? repairDemoScenes(valid.demo) : null
          if (!repaired) {
            report.demosDropped++
            b = null
          } else {
            if (JSON.stringify(repaired) !== JSON.stringify(b.demo)) report.demosRepaired++
            b = { ...b, demo: repaired }
          }
        }
      }

      if (b && b.type === 'stats') {
        const items = b.items.filter((it) => {
          const k = statKey(it.value)
          if (seenStats.has(k) || statShownByChart(it.value)) {
            report.statsDropped++
            return false
          }
          return true
        })
        if (items.length < INTERACTIVE_PAGE_CAPS.minStatsItems) {
          // Not enough fresh figures left to deserve a block; the figures stay "unseen"
          // so a later, richer block can still show them.
          report.blocksDropped++
          b = null
        } else {
          for (const it of items) seenStats.add(statKey(it.value))
          b = { ...b, items }
        }
      }

      if (b && b.type === 'prose') {
        const md = dedupeMd(b.md)
        if (!md) b = null
        else b = { ...b, md }
      } else if (b && b.type === 'callout') {
        const md = dedupeMd(b.md)
        if (!md) b = null
        else b = { ...b, md }
      }

      if (b) {
        const items = listItems(b)
        if (items) {
          if (seenLists.some((l) => listRepeats(items, l))) {
            report.blocksDropped++
            b = null
          } else {
            seenLists.push(items)
          }
        }
      }
      if (b && (b.type === 'chart' || b.type === 'formula') && b.caption) remember(b.caption)
      if (b) blocks.push(b)
      else if (
        block.type !== 'steps' &&
        block.type !== 'demo' &&
        block.type !== 'stats' &&
        block.type !== 'prose' &&
        block.type !== 'callout'
      ) {
        report.blocksDropped++
      }
    }
    if (blocks.length) sections.push({ ...section, blocks })
  }

  // One quiz per page: questions scattered over several sections are gathered in the LAST one
  // (after the reader has been through the material).
  const quizzes = sections.flatMap((sec, si) =>
    sec.blocks.flatMap((b, bi) => (b.type === 'quiz' ? [{ si, bi }] : [])),
  )
  if (quizzes.length > 1) {
    const last = quizzes[quizzes.length - 1]!
    const all = quizzes
      .flatMap(({ si, bi }) => (sections[si]!.blocks[bi] as QuizBlock).questions)
      .slice(0, LEARNING_CAPS.maxQuestions)
    for (const { si, bi } of quizzes) {
      if (si === last.si && bi === last.bi) {
        sections[si] = {
          ...sections[si]!,
          blocks: sections[si]!.blocks.map((b, i) =>
            i === bi ? { ...(b as QuizBlock), questions: all } : b,
          ),
        }
      } else {
        sections[si] = { ...sections[si]!, blocks: sections[si]!.blocks.filter((_, i) => i !== bi) }
      }
    }
  }
  const nonEmpty = sections.filter((sec) => sec.blocks.length > 0)

  const page: PageSpecV1 = {
    ...input,
    sections: nonEmpty.map((s, i) => ({ ...s, id: `s${i + 1}` })),
  }

  // Overview: the cards must add something to the sections, not restate them.
  if (page.overview) {
    const sectionTitles = page.sections.map((s) => s.title)
    const sectionText = page.sections.flatMap((s) =>
      s.blocks.flatMap((b) => (b.type === 'prose' || b.type === 'callout' ? [b.md] : [])),
    )
    const restating = page.overview.cards.filter(
      (c) =>
        sectionTitles.some((t) => similarity(c.title, t) >= 0.5) ||
        sectionText.some((t) => sentencesOf(t).some((s) => similarity(c.body, s) >= 0.7)),
    ).length
    let cards = page.overview.cards
    if (cards.length && restating / cards.length >= 0.5) {
      report.cardsDropped += cards.length
      cards = []
    }
    // a lead that is just the subtitle again adds nothing
    const lead =
      page.hero.subtitle && similarity(page.overview.lead, page.hero.subtitle) >= 0.8
        ? null
        : page.overview.lead
    page.overview = lead ? { lead, cards } : undefined
    if (!page.overview) delete page.overview
  }

  return { page, report }
}
