/**
 * Turns an AI route error payload into a message the user can read.
 *
 * AI routes answer with machine codes (`ai_consent_required`…) and sometimes an `errorKey`.
 * Never show those codes raw: map them to translated messages, else fall back to `general.error`.
 * Client-safe (no server imports).
 */

type Translate = (key: string, params?: Record<string, string | number>) => string

const CONSENT_CODES = new Set(['ai_consent_required', 'AI_CONSENT_REQUIRED'])

/** A server string that is a code (snake/upper case, no spaces) rather than a sentence. */
function looksLikeCode(value: string): boolean {
  return /^[A-Za-z0-9_.-]+$/.test(value)
}

export function aiErrorMessage(
  payload: unknown,
  t: Translate,
  options: {
    /** Pass through server sentences (routes that already localize their messages). */
    allowServerMessage?: boolean
    fallbackKey?: string
  } = {},
): string {
  const fallbackKey = options.fallbackKey ?? 'general.error'
  const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
  const code = typeof data.code === 'string' ? data.code : undefined
  const error = typeof data.error === 'string' ? data.error : undefined
  const errorKey = typeof data.errorKey === 'string' ? data.errorKey : undefined

  const codes = [code, error].filter((c): c is string => !!c)
  if (codes.some((c) => CONSENT_CODES.has(c))) return t('consent.ai.requiredToast')

  if (errorKey) {
    const translated = t(errorKey)
    if (translated && translated !== errorKey) return translated
  }

  if (options.allowServerMessage && error && !looksLikeCode(error)) return error

  return t(fallbackKey)
}
