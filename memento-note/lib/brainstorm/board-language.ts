/**
 * Language of a brainstorming board: the one its starting question is written in. A question asked
 * in French gets French ideas, whatever the language of the interface or of the notes behind it.
 *
 * SERVER ONLY (reads the request and the translation files).
 */
import { detectAll } from 'tinyld'
import { LANGUAGE_NAMES } from '@/lib/ai/language-names'
import { detectUserLanguage } from '@/lib/i18n/detect-user-language'
import {
  SUPPORTED_LANGUAGES,
  isSupportedLanguage,
  type SupportedLanguage,
} from '@/lib/i18n/languages'
import { getTranslationValue, loadTranslations } from '@/lib/i18n/load-translations'

export type BoardTranslate = (key: string) => string

export interface BoardLanguage {
  code: SupportedLanguage
  /** English name, for the prompts: "French". */
  name: string
  t: BoardTranslate
}

const RELATIONS = new Set(['derived_from', 'opposes', 'extends', 'synthesizes', 'transposes'])

function supported(code?: string | null): SupportedLanguage | null {
  return isSupportedLanguage(code) ? code : null
}

/** Markdown line of a note behind an idea: how the idea relates to it, its link, why. */
export function noteRefLine(
  ref: {
    relation: string
    explanation: string
    noteId: string | null
    note: { title: string | null } | null
  },
  t: BoardTranslate,
): string {
  const relation = RELATIONS.has(ref.relation) ? ref.relation : 'linkedNotes'
  const link = `[${ref.note?.title || t('notes.untitled')}](note:${ref.noteId})`
  return `- **${t(`brainstorm.${relation}`)}** ${link}${ref.explanation ? ` — ${ref.explanation}` : ''}`
}

/** Language of a text someone typed; null when it says too little (a name, two or three words). */
export function writtenLanguage(text: string): SupportedLanguage | null {
  const sample = text.slice(0, 2000)
  const letters = sample.match(/\p{L}/gu)?.length ?? 0
  const latin = sample.match(/\p{Script=Latin}/gu)?.length ?? 0
  const latinScript = latin > letters * 0.6
  // One word in another script already tells; in Latin letters, many words exist in several languages.
  if (!letters || (latinScript && sample.trim().split(/\s+/).length < 4)) return null

  const [best, next] = detectAll(sample, { only: [...SUPPORTED_LANGUAGES] })
  // tinyld scores are not probabilities: what counts is how far the first language leads.
  if (!best || best.accuracy < (next?.accuracy ?? 0) * 1.5) return null
  // Persian is sometimes detected as Arabic: these four letters exist only in Persian.
  if (best.lang === 'ar' && /[پچژگ]/.test(sample)) return 'fa'
  return supported(best.lang)
}

/** `interfaceLanguage`: used when the question does not tell; read from the request when missing. */
export async function boardLanguage(
  seedIdea: string,
  interfaceLanguage?: string,
): Promise<BoardLanguage> {
  const code =
    writtenLanguage(seedIdea) ?? supported(interfaceLanguage) ?? (await detectUserLanguage())
  const translations = await loadTranslations(code)
  return {
    code,
    name: LANGUAGE_NAMES[code] ?? 'English',
    t: (key) => getTranslationValue(translations, key),
  }
}
