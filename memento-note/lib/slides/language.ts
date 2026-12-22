/**
 * Language of a deck: detection from the notes, and the scripts that read right to left.
 */
import { detectAll } from 'tinyld'
import { LANGUAGE_NAMES } from '@/lib/ai/language-names'
import type { NoteSource } from '@/lib/ai/note-source'
import { splitInlineMath } from './spec'

const RTL_LANGS = new Set(['ar', 'fa', 'he', 'ur'])

/** "fa-IR" → "fa" */
export function baseLang(lang: string | null | undefined): string {
  return (lang || 'fr').toLowerCase().split(/[-_]/)[0]!
}

export function isRtlLang(lang: string | null | undefined): boolean {
  return RTL_LANGS.has(baseLang(lang))
}

/**
 * Language of the deck: the notes' own. The stored note language can be missing or stale, so a
 * confident detection on a long enough source wins over it.
 */
export function deckLanguage(source: NoteSource, stored?: string | null): string | null {
  const known = stored && LANGUAGE_NAMES[stored] ? stored : null
  const text = splitInlineMath(source.text.replace(/\$\$[^$]*\$\$/g, ' '))
    .filter((part) => !part.math)
    .map((part) => part.text)
    .join(' ')
    .replace(/\[Image[^\]]*\]/g, ' ')
    .replace(/[#>*_`|-]+/g, ' ')
  // tinyld scores are not probabilities: what counts is how far the first language leads.
  const [best, next] = text.trim() ? detectAll(text) : []
  const lead = best ? best.accuracy / Math.max(next?.accuracy ?? 0, 1e-3) : 0
  const detected = best && LANGUAGE_NAMES[best.lang] && best.accuracy >= 0.1 ? best.lang : null
  if (!known) return detected && lead >= 3 ? detected : null
  if (detected && detected !== known && lead >= 10 && source.wordCount >= 80) return detected
  return known
}
