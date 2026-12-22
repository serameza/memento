/**
 * Quality gates for generated page sections — pure functions, no LLM.
 *
 * The model is asked to use the note only; these checks verify it did, and remove (or reject)
 * what cannot be traced back to the note: figures that are not in it, cards whose content has
 * no overlap with it, a catalogue simulator unrelated to its topic.
 */
import { listSimulators } from '@/lib/simulators'
import { plainText } from '@/lib/interactive-page/math-text'
import type { PageBlock, PageSection } from '@/lib/interactive-page'
import type { PageValidationIssue } from '@/lib/interactive-page'

// ── Numbers ──────────────────────────────────────────────────────────────────

/** Every number written in the text, « 2 000 » and « 0,2 » read the way a person writes them. */
export function numbersIn(text: string): number[] {
  const t = text.replace(/(\d)[\s  ](?=\d{3}(?!\d))/g, '$1').replace(/(\d),(\d)/g, '$1.$2')
  return (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => Number.isFinite(n))
}

export function sourceNumberSet(sourceText: string): Set<number> {
  return new Set(numbersIn(plainText(sourceText)))
}

function close(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-6)
}

function numberInSource(n: number, source: Set<number>): boolean {
  for (const s of source) if (close(n, s)) return true
  return false
}

/** A stat value (« 85 % », « 4 W », « 8,7 A ») is grounded when each number in it is in the note. */
export function statGrounded(value: string, source: Set<number>): boolean {
  const nums = numbersIn(plainText(value))
  if (nums.length === 0) return true // « Oui », « — »: nothing numeric to check
  return nums.every((n) => numberInSource(n, source))
}

// ── Vocabulary overlap ───────────────────────────────────────────────────────

function stem(w: string): string {
  return w.slice(0, 5)
}

function contentWords(text: string): string[] {
  return plainText(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 3)
}

function sourceStems(sourceText: string): Set<string> {
  return new Set(contentWords(sourceText).map(stem))
}

/** Share of a text's content words (as 5-letter stems) found in the note. 1 when it has none. */
function groundedness(text: string, source: Set<string>): number {
  const words = contentWords(text)
  if (words.length === 0) return 1
  return words.filter((w) => source.has(stem(w))).length / words.length
}

// ── Catalogue simulators ─────────────────────────────────────────────────────

function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/** A curated simulator (Carnot, T-S…) is only relevant when the note is about its subject. */
export function catalogSimMatchesNote(simId: string, sourceText: string): boolean {
  const plugin = listSimulators().find((p) => p.id === simId)
  if (!plugin) return false
  const hay = norm(sourceText)
  return plugin.keywords.some((k) => hay.includes(norm(k)))
}

export function anyCatalogSimMatches(sourceText: string): boolean {
  return listSimulators().some((p) => catalogSimMatchesNote(p.id, sourceText))
}

// ── Section gate ─────────────────────────────────────────────────────────────

const MIN_GROUNDED = 0.5

type GateResult = { section: PageSection; issues: PageValidationIssue[] }

/**
 * Remove what is not grounded in the note; report what cannot be removed without gutting the
 * section so the model can try again.
 */
export function gateSection(section: PageSection, sourceText: string): GateResult {
  const issues: PageValidationIssue[] = []
  const nums = sourceNumberSet(sourceText)
  const stems = sourceStems(sourceText)
  const blocks: PageBlock[] = []

  for (const [bi, block] of section.blocks.entries()) {
    const path = `blocks[${bi}]`

    if (block.type === 'stats') {
      const items = block.items.filter((it) => statGrounded(it.value, nums))
      if (items.length < block.items.length) {
        issues.push({
          code: 'ungrounded_figure',
          path,
          message: `Stat figure(s) not in the note: ${block.items
            .filter((it) => !statGrounded(it.value, nums))
            .map((it) => it.value)
            .join(', ')}. Use only figures written in the note.`,
        })
      }
      if (items.length >= 2) blocks.push({ ...block, items })
      continue
    }

    if (block.type === 'chart') {
      const values = block.payload.series.flatMap((s) => s.values)
      const ok = values.every((v) => numberInSource(Math.abs(v), nums))
      if (!ok) {
        issues.push({
          code: 'ungrounded_chart',
          path,
          message:
            'Chart values must all be numbers written in the note. Fix the series or remove the chart.',
        })
        continue
      }
    }

    if (block.type === 'demo') {
      let bad = false
      for (const panel of block.demo.scene.panels) {
        if (
          panel.type === 'chart' &&
          !panel.payload.series
            .flatMap((s) => s.values)
            .every((v) => numberInSource(Math.abs(v), nums))
        )
          bad = true
        if (
          panel.type === 'heatmap-matrix' &&
          !panel.payload.values.flat().every((v) => numberInSource(Math.abs(v), nums))
        )
          bad = true
      }
      if (bad) {
        issues.push({
          code: 'ungrounded_demo_data',
          path,
          message: 'Demo chart/heatmap values must all be numbers written in the note.',
        })
        continue
      }
    }

    if (
      block.type === 'sim' &&
      block.sim.simId !== 'generic-formula' &&
      !catalogSimMatchesNote(block.sim.simId, sourceText)
    ) {
      issues.push({
        code: 'catalog_sim_unrelated',
        path,
        message: `Simulator "${block.sim.simId}" has nothing to do with this note. Use a "generic-formula" simulator with the note's own formula, or no simulator.`,
      })
      continue
    }

    if (block.type === 'flashcards') {
      const cards = block.cards.filter(
        (c) => groundedness(`${c.front} ${c.back}`, stems) >= MIN_GROUNDED,
      )
      if (cards.length < block.cards.length) {
        issues.push({
          code: 'ungrounded_cards',
          path,
          message:
            'Some flashcards say things that are not in the note. Cards must restate the note only.',
        })
      }
      if (cards.length >= 3) blocks.push({ ...block, cards })
      continue
    }

    if (block.type === 'quiz') {
      const questions = block.questions.filter((q) => {
        const right = q.answer.map((i) => q.choices[i] ?? '').join(' ')
        return groundedness(`${q.q} ${right} ${q.explanation ?? ''}`, stems) >= MIN_GROUNDED
      })
      if (questions.length < block.questions.length) {
        issues.push({
          code: 'ungrounded_quiz',
          path,
          message:
            'Some quiz questions test things that are not in the note. Ask only about what the note says, with the right answer taken from it.',
        })
      }
      if (questions.length >= 1) blocks.push({ ...block, questions })
      continue
    }

    if (block.type === 'exercise') {
      if (groundedness(`${block.statement} ${block.solution}`, stems) < 0.4) {
        issues.push({
          code: 'ungrounded_exercise',
          path,
          message: 'Exercise is not based on the note.',
        })
        continue
      }
    }

    if (block.type === 'checklist' && groundedness(block.items.join(' '), stems) < MIN_GROUNDED) {
      issues.push({
        code: 'ungrounded_checklist',
        path,
        message: 'Checklist items must come from the note.',
      })
      continue
    }

    if (
      block.type === 'timeline' &&
      groundedness(block.items.map((i) => `${i.title} ${i.body ?? ''}`).join(' '), stems) <
        MIN_GROUNDED
    ) {
      issues.push({
        code: 'ungrounded_timeline',
        path,
        message: 'Timeline entries must come from the note.',
      })
      continue
    }

    blocks.push(block)
  }

  return { section: { ...section, blocks }, issues }
}
