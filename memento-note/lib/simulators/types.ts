import type { IntentId } from '@/lib/interactive-demo/types'

/** Bilingual label — page content follows the note's language, not the UI locale. */
export type SimI18n = { fr: string; en: string }

export type SimParamDef = {
  id: string
  /** KaTeX symbol (without $…$), e.g. "T_c" */
  symbol: string
  label: SimI18n
  min: number
  max: number
  step: number
  defaultValue: number
  unit?: string
  intent?: IntentId
}

export type SimOutputDef = {
  id: string
  /** KaTeX symbol (without $…$), e.g. "\\mathrm{COP}" */
  symbol: string
  label: SimI18n
  unit?: string
  intent?: IntentId
  /** Fraction digits for display (default 2). */
  digits?: number
}

/**
 * A curated interactive simulator plugin (catalog).
 * The AI never writes simulation code — it picks a plugin and a preset.
 * `compute` must be pure and deterministic; it runs client-side on every
 * slider move and once server-side at validation time.
 */
export type SimulatorPlugin = {
  family: 'sim'
  id: string
  title: SimI18n
  /** Shown to the LLM for content matching. */
  summary: SimI18n
  keywords: string[]
  params: SimParamDef[]
  outputs: SimOutputDef[]
  compute(env: Record<string, number>): Record<string, number>
}

// ── Animated pedagogical scenes (Play/Step narration over a coded scene) ────

export type AnimBeat = {
  id: string
  speak: SimI18n
}

/**
 * A curated ANIMATION plugin: a hand-coded parametric scene (like the demos
 * on distill.pub / the Kimi AttnRes page) driven beat-by-beat by the shared
 * player chrome. The view component receives `stepIndex` and renders the
 * scene state — transitions are CSS (transform/opacity) only.
 */
export type AnimPlugin = {
  family: 'anim'
  id: string
  title: SimI18n
  summary: SimI18n
  keywords: string[]
  disclaimer?: SimI18n
  /** Narration beats; step N of the player = beat N. */
  beats: AnimBeat[]
}

export type AnyPlugin = SimulatorPlugin | AnimPlugin
