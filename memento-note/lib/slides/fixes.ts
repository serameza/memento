/**
 * Corrections the checks apply to the model's draft (`normalizeDeck`). Kept as codes so the
 * interface can tell the user in their language; `describeFix` writes the French line kept in
 * the agent log. No server import: the dialogs read the summary too.
 */

export type SlideFixCode =
  | 'figures_unverified'
  | 'chart_unverified'
  | 'chart_too_few'
  | 'formula_invalid'
  | 'image_unknown'
  | 'quote_unverified'
  | 'layout_unknown'
  | 'slides_over_limit'

export interface SlideFix {
  code: SlideFixCode
  /** Slide number in the draft (1-based), when the fix concerns one slide */
  slide?: number
  /** Items removed (figures, formulas, slides); 1 when absent */
  count?: number
  /** The unknown layout name, for the log */
  layout?: string
}

export function describeFix(fix: SlideFix): string {
  const where = fix.slide ? `slide ${fix.slide}: ` : ''
  const n = fix.count ?? 1
  switch (fix.code) {
    case 'figures_unverified':
      return `${where}${n} figure(s) removed, not in the note`
    case 'chart_unverified':
      return `${where}chart removed (values not in the note)`
    case 'chart_too_few':
      return `${where}chart removed (fewer than 2 values)`
    case 'formula_invalid':
      return `${where}${n} invalid formula(s) removed`
    case 'image_unknown':
      return `${where}unknown image removed`
    case 'quote_unverified':
      return `${where}quote not in the note, shown without attribution`
    case 'layout_unknown':
      return `${where}unknown layout "${fix.layout ?? ''}"`
    case 'slides_over_limit':
      return `${n} extra slide(s) removed`
  }
}

/**
 * What the user is told, in this order. An unknown layout is left out: the slide is rewritten as
 * a list, nothing taken from the note is lost or changed.
 */
const SHOWN: Array<{ code: SlideFixCode; key: string; sumCounts: boolean }> = [
  { code: 'chart_unverified', key: 'slides.fixes.chartUnverified', sumCounts: false },
  { code: 'chart_too_few', key: 'slides.fixes.chartTooFew', sumCounts: false },
  { code: 'figures_unverified', key: 'slides.fixes.figuresUnverified', sumCounts: true },
  { code: 'quote_unverified', key: 'slides.fixes.quoteUnverified', sumCounts: false },
  { code: 'image_unknown', key: 'slides.fixes.imageUnknown', sumCounts: false },
  { code: 'formula_invalid', key: 'slides.fixes.formulaInvalid', sumCounts: true },
  { code: 'slides_over_limit', key: 'slides.fixes.slidesOverLimit', sumCounts: true },
]

export interface FixSummaryLine {
  /** i18n key, singular or plural form already chosen; takes `{count}` */
  key: string
  count: number
}

/** One line per kind of correction. Accepts anything (API JSON) and ignores what it cannot read. */
export function summarizeFixes(fixes: unknown): FixSummaryLine[] {
  if (!Array.isArray(fixes)) return []
  const valid = fixes.filter(
    (f): f is SlideFix => !!f && typeof f === 'object' && typeof (f as SlideFix).code === 'string',
  )
  const lines: FixSummaryLine[] = []
  for (const { code, key, sumCounts } of SHOWN) {
    const matching = valid.filter((f) => f.code === code)
    if (!matching.length) continue
    const count = sumCounts
      ? matching.reduce(
          (sum, f) => sum + (typeof f.count === 'number' && f.count > 0 ? f.count : 1),
          0,
        )
      : matching.length
    lines.push({ key: `${key}${count === 1 ? 'One' : 'Many'}`, count })
  }
  return lines
}
