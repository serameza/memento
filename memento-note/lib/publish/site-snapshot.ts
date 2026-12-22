import { computePublishedSourceHash } from '@/lib/publish/template-render'
import { normalizeSlugInput } from '@/lib/publish/slug'
import type { ArticleTheme } from '@/lib/publish/article-types'
import {
  NOTE_SLUG_MAX,
  SITE_MAX_NOTES,
  SITE_SNAPSHOT_VERSION,
  cleanSiteDescription,
  isValidNoteSlug,
  type SiteSnapshot,
  type SiteSnapshotNote,
} from '@/lib/publish/site-types'

/** The part of a Note a site snapshot needs. */
interface SiteNoteSource {
  id: string
  title?: string | null
  content?: string | null
}

type SiteSnapshotErrorCode = 'empty' | 'foreign' | 'tooMany'

export class SiteSnapshotError extends Error {
  constructor(
    public code: SiteSnapshotErrorCode,
    public noteIds: string[] = [],
  ) {
    super(`site snapshot: ${code}`)
  }
}

/** Address of a note inside its site, from its title ("My first note" → my-first-note). */
export function deriveNoteSlug(title: string | null | undefined): string {
  let slug = normalizeSlugInput(title || '').replace(/^-+|-+$/g, '')
  if (slug.length > NOTE_SLUG_MAX) {
    const cut = slug.slice(0, NOTE_SLUG_MAX)
    const lastHyphen = cut.lastIndexOf('-')
    slug = (lastHyphen > NOTE_SLUG_MAX * 0.5 ? cut.slice(0, lastHyphen) : cut).replace(/-+$/g, '')
  }
  return isValidNoteSlug(slug) ? slug : 'note'
}

/** `base`, else `base-2`, `base-3`… — the first one not in `taken` (which is updated). */
export function uniqueNoteSlug(base: string, taken: Set<string>): string {
  let candidate = isValidNoteSlug(base) ? base : 'note'
  for (let n = 2; taken.has(candidate); n++) {
    const suffix = `-${n}`
    candidate = `${(isValidNoteSlug(base) ? base : 'note').slice(0, NOTE_SLUG_MAX - suffix.length).replace(/-+$/g, '')}${suffix}`
  }
  taken.add(candidate)
  return candidate
}

interface BuildSiteSnapshotInput {
  /** The notes the owner may publish: the notebook's own, not trashed. */
  notes: SiteNoteSource[]
  /** Chosen notes, in reading order. */
  selectedNoteIds: string[]
  theme: ArticleTheme
  description?: string
  indexable?: boolean
  /** The snapshot being replaced: its note addresses (and first publication dates) are kept. */
  previous?: SiteSnapshot | null
  now?: Date
}

/**
 * Builds the snapshot of a site: the selected notes, in the given order, frozen as they are now.
 * - a note that is not among `notes` (another user's, another notebook's, trashed) is refused, not skipped;
 * - the address of a note already in `previous` never changes, even when its title does;
 * - addresses are unique within the site.
 */
export function buildSiteSnapshot(input: BuildSiteSnapshotInput): SiteSnapshot {
  const now = input.now ?? new Date()
  const byId = new Map(input.notes.map((n) => [n.id, n]))

  const ids: string[] = []
  const seen = new Set<string>()
  for (const id of input.selectedNoteIds) {
    if (typeof id !== 'string' || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  if (ids.length === 0) throw new SiteSnapshotError('empty')
  if (ids.length > SITE_MAX_NOTES) throw new SiteSnapshotError('tooMany')
  const foreign = ids.filter((id) => !byId.has(id))
  if (foreign.length) throw new SiteSnapshotError('foreign', foreign)

  const previousByNote = new Map((input.previous?.notes ?? []).map((n) => [n.noteId, n]))

  // addresses already given come first, so a new note whose title looks alike can not take one away
  const taken = new Set<string>()
  const slugs = new Map<string, string>()
  for (const id of ids) {
    const old = previousByNote.get(id)
    if (old && isValidNoteSlug(old.slug) && !taken.has(old.slug)) {
      taken.add(old.slug)
      slugs.set(id, old.slug)
    }
  }
  for (const id of ids) {
    if (!slugs.has(id)) slugs.set(id, uniqueNoteSlug(deriveNoteSlug(byId.get(id)!.title), taken))
  }

  const notes: SiteSnapshotNote[] = ids.map((id) => {
    const source = byId.get(id)!
    const content = source.content || ''
    return {
      noteId: id,
      slug: slugs.get(id)!,
      title: (source.title || '').trim(),
      content,
      sourceHash: computePublishedSourceHash(content),
      publishedAt: previousByNote.get(id)?.publishedAt ?? now.toISOString(),
    }
  })

  return {
    version: SITE_SNAPSHOT_VERSION,
    theme: input.theme,
    description: cleanSiteDescription(input.description),
    indexable: input.indexable === true,
    notes,
  }
}

/**
 * The published notes that no longer match their live version: edited (content or title), moved out of
 * the notebook or trashed. New notes in the notebook are NOT a change: nothing was promised about them.
 */
export function changedSnapshotNoteIds(
  snapshot: SiteSnapshot,
  liveNotes: SiteNoteSource[],
): string[] {
  const live = new Map(liveNotes.map((n) => [n.id, n]))
  return snapshot.notes
    .filter((entry) => {
      const current = live.get(entry.noteId)
      if (!current) return true
      if ((current.title || '').trim() !== entry.title) return true
      return computePublishedSourceHash(current.content || '') !== entry.sourceHash
    })
    .map((entry) => entry.noteId)
}

export function isSnapshotStale(snapshot: SiteSnapshot, liveNotes: SiteNoteSource[]): boolean {
  return changedSnapshotNoteIds(snapshot, liveNotes).length > 0
}

/** Address suggested for a new site, from the notebook's name. */
export function deriveSiteSlug(name: string | null | undefined): string {
  const base = normalizeSlugInput(name || '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
  return base.length >= 3 ? base : 'carnet'
}
