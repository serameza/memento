/**
 * A value inserted into a translated sentence ({title}, {count}…).
 *
 * In a right-to-left language (Persian, Arabic):
 * - numbers are written with the language's own digits, like every other number of the interface
 *   (no "71" next to "۷۱"); no thousands separator, so a year stays a year;
 * - a text that contains left-to-right letters (a French note title, a name) is isolated with
 *   FSI…PDI, so its punctuation and the quotes around it stay where they belong instead of being
 *   flipped by the surrounding Persian.
 * Other languages: the value is inserted as is.
 */
const RTL = new Set(['ar', 'fa'])
const LTR_LETTER = /[A-Za-zÀ-ɏЀ-ӿ]/

const formatters = new Map<string, Intl.NumberFormat>()

export function formatTranslationParam(value: string | number, lang: string): string {
  if (!RTL.has(lang)) return String(value)
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return String(value)
    let f = formatters.get(lang)
    if (!f) {
      f = new Intl.NumberFormat(lang, { useGrouping: false, maximumFractionDigits: 20 })
      formatters.set(lang, f)
    }
    return f.format(value)
  }
  return LTR_LETTER.test(value) ? `⁨${value}⁩` : value
}

/** Replaces every {param} of a translated string. */
export function interpolate(
  template: string,
  params: Record<string, string | number>,
  lang: string,
): string {
  let out = template
  for (const [name, raw] of Object.entries(params)) {
    out = out.split(`{${name}}`).join(formatTranslationParam(raw, lang))
  }
  return out
}
