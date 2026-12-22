/**
 * What the user asks of a deck (purpose, audience, length). Shared by the UI, the API routes and
 * the generator; stored on the one-shot agent as `slide-intent:{json}`.
 */

export type SlidePurpose =
  | 'auto'
  | 'proposal'
  | 'workshop'
  | 'course'
  | 'summary'
  | 'project'
  | 'pitch'
  | 'strategy'
  | 'board'
export type SlideAudience = 'auto' | 'student' | 'team' | 'board' | 'client' | 'general'

export interface SlideIntent {
  purpose?: SlidePurpose
  audience?: SlideAudience
  /** Exact number of slides wanted (cover and last slide included); auto when absent */
  slideCount?: number
}

export const SLIDE_COUNT_MIN = 3
export const SLIDE_COUNT_MAX = 12

function clampSlideCount(value: unknown): number | undefined {
  const n =
    typeof value === 'number' ? value : typeof value === 'string' ? parseInt(value, 10) : NaN
  if (!Number.isFinite(n)) return undefined
  return Math.min(SLIDE_COUNT_MAX, Math.max(SLIDE_COUNT_MIN, Math.round(n)))
}

const PURPOSES = new Set<SlidePurpose>([
  'auto',
  'proposal',
  'workshop',
  'course',
  'summary',
  'project',
  'pitch',
  'strategy',
  'board',
])
const AUDIENCES = new Set<SlideAudience>(['auto', 'student', 'team', 'board', 'client', 'general'])

export function normalizeIntent(raw: unknown): SlideIntent {
  if (!raw || typeof raw !== 'object') return { purpose: 'auto', audience: 'auto' }
  const r = raw as Record<string, unknown>
  // Older clients sent a "template" instead of a purpose.
  const legacy: Record<string, SlidePurpose> = {
    'board-update': 'board',
    'quarterly-results': 'board',
    'project-status': 'project',
    'strategy-review': 'strategy',
  }
  const purposeRaw =
    typeof r.purpose === 'string' && r.purpose !== 'auto'
      ? r.purpose
      : typeof r.template === 'string'
        ? (legacy[r.template] ?? 'auto')
        : 'auto'
  return {
    purpose: PURPOSES.has(purposeRaw as SlidePurpose) ? (purposeRaw as SlidePurpose) : 'auto',
    audience: AUDIENCES.has(r.audience as SlideAudience) ? (r.audience as SlideAudience) : 'auto',
    slideCount: clampSlideCount(r.slideCount),
  }
}

export function encodeSlideIntent(intent: SlideIntent): string {
  return `slide-intent:${JSON.stringify(normalizeIntent(intent))}`
}

/** Reads `slide-intent:{json}` and the older `template:xxx` descriptions. */
export function decodeSlideIntent(description?: string | null): SlideIntent {
  if (!description) return normalizeIntent(null)
  if (description.startsWith('slide-intent:')) {
    try {
      return normalizeIntent(JSON.parse(description.slice('slide-intent:'.length)))
    } catch {
      return normalizeIntent(null)
    }
  }
  if (description.startsWith('template:'))
    return normalizeIntent({ template: description.slice('template:'.length).trim() })
  return normalizeIntent(null)
}
