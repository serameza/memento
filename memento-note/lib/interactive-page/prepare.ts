import { finalizeInteractivePage } from './finalize'
import { validateInteractivePage } from './validate'
import type { PageSpecV1 } from './types'

/**
 * A stored PageSpecV1 (JSON string) → the page to render. Validated non-strict so pages published
 * by earlier versions keep rendering, then cleaned up (fake placeholder charts, derivations that
 * are really lists, repeated figures…) — a read-time pass, the stored snapshot is never rewritten.
 */
export function prepareStoredPage(
  publishedContent: string,
): { ok: true; page: PageSpecV1 } | { ok: false; error: string } {
  let raw: unknown
  try {
    raw = JSON.parse(publishedContent)
  } catch {
    return { ok: false, error: 'Unreadable interactive page JSON' }
  }
  const result = validateInteractivePage(raw)
  if (!result.ok) return { ok: false, error: result.issues[0]?.message || 'Invalid PageSpec' }
  return { ok: true, page: finalizeInteractivePage(result.page).page }
}
