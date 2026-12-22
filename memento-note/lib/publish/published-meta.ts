/**
 * Settings of a published page, stored in Note.publishedMeta (Json).
 * The parser is tolerant: it is fed whatever the column holds (older rows, hand-edited data, junk)
 * and always returns a usable object.
 */

export const META_LIMITS = {
  dek: 300,
  seoTitle: 70,
  seoDescription: 160,
} as const

/** 'auto' = the leading picture of the note (if any), 'none' = no cover, otherwise the URL of one of the note's pictures. */
export type PublishedCover = 'auto' | 'none' | string

export interface PublishedMeta {
  dek?: string
  seoTitle?: string
  seoDescription?: string
  cover?: PublishedCover
  /** Search engines may list the page. Default false. */
  indexable?: boolean
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return undefined
  const chars = Array.from(text)
  return chars.length > max ? chars.slice(0, max).join('').trim() : text
}

function cleanCover(value: unknown): PublishedCover | undefined {
  if (typeof value !== 'string') return undefined
  const v = value.trim()
  if (!v || v.length > 2000) return undefined
  if (v === 'auto' || v === 'none') return v
  return v
}

/** Json column / request body → PublishedMeta. Unknown keys and badly typed values are dropped, texts are cut to their limit. */
export function parsePublishedMeta(json: unknown): PublishedMeta {
  let value = json
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return {}
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const raw = value as Record<string, unknown>
  const meta: PublishedMeta = {}
  const dek = cleanText(raw.dek, META_LIMITS.dek)
  if (dek) meta.dek = dek
  const seoTitle = cleanText(raw.seoTitle, META_LIMITS.seoTitle)
  if (seoTitle) meta.seoTitle = seoTitle
  const seoDescription = cleanText(raw.seoDescription, META_LIMITS.seoDescription)
  if (seoDescription) meta.seoDescription = seoDescription
  const cover = cleanCover(raw.cover)
  if (cover) meta.cover = cover
  if (typeof raw.indexable === 'boolean') meta.indexable = raw.indexable
  return meta
}

/** What is written to the column: empty settings are stored as null. */
export function serializePublishedMeta(meta: PublishedMeta): PublishedMeta | null {
  const clean = parsePublishedMeta(meta)
  return Object.keys(clean).length ? clean : null
}

/** Every human-facing text of the settings (fed to moderation). */
export function metaTexts(meta: PublishedMeta): string[] {
  return [meta.dek, meta.seoTitle, meta.seoDescription].filter((s): s is string => Boolean(s))
}
