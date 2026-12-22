/** Interactive Page schema v1 — caps & allowlists (spec Kimi / AttnRes). */

export const INTERACTIVE_PAGE_SCHEMA_VERSION = 1 as const

export const INTERACTIVE_PAGE_CAPS = {
  maxSections: 8,
  maxBlocksPerSection: 12,
  maxDemosPerPage: 5,
  maxSimsPerPage: 3,
  maxOverviewCards: 4,
  minOverviewCards: 2,
  maxStatsItems: 5,
  minStatsItems: 2,
  maxJsonBytes: 128 * 1024,
} as const

export const SIM_CAPS = {
  maxParams: 4,
  maxComputed: 6,
  maxExprChars: 200,
} as const

export const LEARNING_CAPS = {
  minQuestions: 1,
  maxQuestions: 6,
  minChoices: 2,
  maxChoices: 5,
  minCards: 3,
  maxCards: 12,
  minChecklistItems: 2,
  maxChecklistItems: 12,
  minTimelineItems: 2,
  maxTimelineItems: 10,
  maxQuizzesPerPage: 3,
  maxFlashcardSetsPerPage: 2,
} as const

export const STEPS_CAPS = {
  minSteps: 2,
  maxSteps: 12,
} as const

export const CALLOUT_KINDS = ['definition', 'warning', 'tip', 'note'] as const

/**
 * Human / locale strings — may contain hex in prose; skipped by color scan.
 * Must stay in sync with validate + translate strip.
 */
const PAGE_HUMAN_STRING_KEYS = [
  // page-level
  'lang',
  'kicker',
  'title',
  'subtitle',
  'meta',
  'lead',
  'badge',
  'body',
  'footer',
  // blocks
  'md',
  'tex',
  'caption',
  'alt',
  'value',
  'label',
  'columns',
  'rows',
  // sim blocks
  'symbol',
  'expr',
  'intro',
  'xLabel',
  'yLabel',
  // steps blocks
  'rule',
  // learning blocks
  'q',
  'choices',
  'explanation',
  'front',
  'back',
  'statement',
  'hint',
  'solution',
  'items',
  'when',
  'categories',
  'unit',
  // inherited from demos (speak etc. scanned via demo validator)
  'speak',
  'text',
  'disclaimer',
  'rowLabels',
  'colLabels',
] as const

const PAGE_HUMAN_SET = new Set<string>(PAGE_HUMAN_STRING_KEYS)

export function isPageHumanStringKey(key: string): boolean {
  return PAGE_HUMAN_SET.has(key)
}
