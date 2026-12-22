/** Public address of a published note: /p/<slug>. */

const SLUG_MIN = 3
export const SLUG_MAX = 80

/** Words that must never be a public address (routes under /p, app areas, lookalikes of system pages). */
const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'preview',
  'publish-preview',
  'report',
  'api',
  'admin',
  'new',
  'edit',
  'settings',
  'login',
  'logout',
  'register',
  'home',
  'app',
  'static',
  'public',
  'assets',
  'uploads',
  'mcp',
  'support',
  'help',
  'about',
  'terms',
  'privacy',
  'legal',
  'pricing',
  'updates',
  'billing',
  'account',
  'null',
  'undefined',
  'memento',
])

type SlugCheck =
  | { ok: true; slug: string }
  | { ok: false; reason: 'empty' | 'tooShort' | 'tooLong' | 'invalid' | 'reserved' }

/** Lowercases and turns spaces/underscores into hyphens while the user types. Does not validate. */
export function normalizeSlugInput(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
}

/** Strict check of a slug as it will be stored: a-z, 0-9 and single hyphens, 3 to 80 characters, not reserved. */
export function validateSlug(input: unknown): SlugCheck {
  if (typeof input !== 'string' || !input.trim()) return { ok: false, reason: 'empty' }
  const slug = input.trim()
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return { ok: false, reason: 'invalid' }
  if (slug.length < SLUG_MIN) return { ok: false, reason: 'tooShort' }
  if (slug.length > SLUG_MAX) return { ok: false, reason: 'tooLong' }
  if (RESERVED_SLUGS.has(slug)) return { ok: false, reason: 'reserved' }
  return { ok: true, slug }
}

export function slugErrorKey(reason: Exclude<SlugCheck, { ok: true }>['reason']): string {
  return reason === 'reserved' ? 'publish.slugReserved' : 'publish.slugInvalid'
}
