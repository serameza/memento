/** Language codes and the names clients send → the English name a prompt should use. */

export const LANGUAGE_NAMES: Record<string, string> = {
  fr: 'French',
  en: 'English',
  es: 'Spanish',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  nl: 'Dutch',
  pl: 'Polish',
  ru: 'Russian',
  zh: 'Chinese',
  ja: 'Japanese',
  ko: 'Korean',
  ar: 'Arabic',
  fa: 'Persian',
  hi: 'Hindi',
  tr: 'Turkish',
}

/** Accepts codes ("fr") and names in any of the spellings the clients send ("Francais", "Persan"). */
export function languageName(value?: string | null): string | null {
  if (!value) return null
  const v = value.trim()
  if (!v || v === 'auto') return null
  const lower = v.toLowerCase()
  if (LANGUAGE_NAMES[lower]) return LANGUAGE_NAMES[lower]!
  const aliases: Record<string, string> = {
    francais: 'French',
    français: 'French',
    espanol: 'Spanish',
    español: 'Spanish',
    deutsch: 'German',
    persan: 'Persian',
    farsi: 'Persian',
    portugais: 'Portuguese',
    italiano: 'Italian',
    chinois: 'Chinese',
    japonais: 'Japanese',
  }
  return aliases[lower] ?? v
}
