import { ARTICLE_THEMES, themeForTemplate, type ArticleTheme } from '@/lib/publish/article-types'

/**
 * A published notebook site stores what it shows in NotebookSite.snapshot (Json): the notes as they were
 * when the owner pressed "Publish" or "Update the site". The public pages render only this.
 */
export const SITE_SNAPSHOT_VERSION = 1
export const SITE_DESCRIPTION_MAX = 300
export const SITE_MAX_NOTES = 200
export const NOTE_SLUG_MAX = 60

export interface SiteSnapshotNote {
  noteId: string
  /** Address of the note inside the site: /c/<site>/<slug>. Stable across updates for the same noteId. */
  slug: string
  title: string
  /** HTML of the note at publication time. */
  content: string
  sourceHash: string
  publishedAt: string
}

export interface SiteSnapshot {
  version: typeof SITE_SNAPSHOT_VERSION
  theme: ArticleTheme
  description: string
  /** Search engines may list the site and its pages. Default false. */
  indexable: boolean
  notes: SiteSnapshotNote[]
}

const NOTE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Words a note address inside a site can never be: they are routes of the site (/c/<site>/report). */
const RESERVED_NOTE_SLUGS: ReadonlySet<string> = new Set(['report', 'preview', 'api'])

export function isValidNoteSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= NOTE_SLUG_MAX &&
    NOTE_SLUG_PATTERN.test(value) &&
    !RESERVED_NOTE_SLUGS.has(value)
  )
}

/** Free text of the site (description): single line of text, no control characters, cut to its limit. */
export function cleanSiteDescription(value: unknown): string {
  if (typeof value !== 'string') return ''
  const text = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const chars = Array.from(text)
  return chars.length > SITE_DESCRIPTION_MAX
    ? chars.slice(0, SITE_DESCRIPTION_MAX).join('').trim()
    : text
}

function siteThemeOrDefault(value: unknown): ArticleTheme {
  return typeof value === 'string' && (ARTICLE_THEMES as readonly string[]).includes(value)
    ? (value as ArticleTheme)
    : 'note'
}

/** NotebookSite.template (legacy values: magazine | brief | essay) → mood. */
export function siteThemeForTemplate(template: string | null | undefined): ArticleTheme {
  return themeForTemplate(template)
}

/**
 * Json column → snapshot, tolerant: anything that is not a version-1 snapshot gives null (the site then
 * falls back to the live notes, as sites published before snapshots do). Malformed entries are dropped.
 */
export function parseSiteSnapshot(json: unknown): SiteSnapshot | null {
  let value = json
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  if (raw.version !== SITE_SNAPSHOT_VERSION || !Array.isArray(raw.notes)) return null

  const seenIds = new Set<string>()
  const seenSlugs = new Set<string>()
  const notes: SiteSnapshotNote[] = []
  for (const item of raw.notes) {
    if (!item || typeof item !== 'object') continue
    const n = item as Record<string, unknown>
    if (typeof n.noteId !== 'string' || !n.noteId || !isValidNoteSlug(n.slug)) continue
    if (seenIds.has(n.noteId) || seenSlugs.has(n.slug)) continue
    seenIds.add(n.noteId)
    seenSlugs.add(n.slug)
    notes.push({
      noteId: n.noteId,
      slug: n.slug,
      title: typeof n.title === 'string' ? n.title : '',
      content: typeof n.content === 'string' ? n.content : '',
      sourceHash: typeof n.sourceHash === 'string' ? n.sourceHash : '',
      publishedAt:
        typeof n.publishedAt === 'string' && !Number.isNaN(new Date(n.publishedAt).getTime())
          ? n.publishedAt
          : new Date(0).toISOString(),
    })
  }

  return {
    version: SITE_SNAPSHOT_VERSION,
    theme: siteThemeOrDefault(raw.theme),
    description: cleanSiteDescription(raw.description),
    indexable: raw.indexable === true,
    notes,
  }
}
