/**
 * Every reader-facing string of a page — what moderation must read.
 * Generic deep walk: a block type added tomorrow is covered without touching this file.
 */
import type { PageSpecV1 } from './types'

/** Code / identifiers rather than words a reader sees. */
const STRUCTURAL_KEYS = new Set([
  'id',
  'type',
  'kind',
  'simId',
  'xParamId',
  'intent',
  'lang',
  'schemaVersion',
  'chartType',
  'style',
  'scope',
  'pattern',
  'transition',
  'from',
  'to',
  'pointTo',
  'ids',
  'targetIds',
  'answer',
])

export function collectPageText(page: PageSpecV1): string[] {
  const out: string[] = []
  const walk = (v: unknown, key: string) => {
    if (typeof v === 'string') {
      if (!STRUCTURAL_KEYS.has(key) && v.trim()) out.push(v)
    } else if (Array.isArray(v)) {
      for (const it of v) walk(it, key)
    } else if (v && typeof v === 'object') {
      for (const [k, val] of Object.entries(v)) walk(val, k)
    }
  }
  walk(page, '')
  return out
}
