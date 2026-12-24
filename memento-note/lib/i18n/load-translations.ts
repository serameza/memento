import type { SupportedLanguage } from './languages'

export type { SupportedLanguage }

/** Nested texts of a locales/*.json file. */
export type Translations = { [key: string]: any }

/** Top-level sections used by the public site (published notes and notebooks). */
export const PUBLIC_SECTIONS = [
  'publish',
  'publishReport',
  'interactivePage',
  'general',
  'common',
] as const
/** Top-level sections used by the sign-in, sign-up and password pages. */
export const AUTH_SECTIONS = [
  'auth',
  'demo',
  'languages',
  'resetPassword',
  'general',
  'common',
] as const

/**
 * Keeps the sections a group of pages needs: a whole file weighs 330 to 370 KB and travels in the
 * page. Pass `partialTranslations` to LanguageProvider with the result: a section forgotten here
 * is then loaded in the browser.
 */
export function pickSections(
  translations: Translations,
  sections: readonly string[],
): Translations {
  return Object.fromEntries(
    sections.map((s) => [s, translations[s]]).filter(([, v]) => v !== undefined),
  ) as Translations
}

type Tree = { [key: string]: string | Tree }

/** `texts`, with the English text wherever a key is missing. */
function fillWithEnglish(texts: Tree, english: Tree): Tree {
  const out: Tree = { ...texts }
  for (const [key, value] of Object.entries(english)) {
    const own = out[key]
    if (own === undefined) out[key] = value
    else if (typeof own === 'object' && own !== null && typeof value === 'object')
      out[key] = fillWithEnglish(own, value)
  }
  return out
}

const filled = new Map<SupportedLanguage, { source: unknown; texts: Translations }>()

/**
 * Load translations from JSON files. A key that a language does not have yet is in English, so
 * the browser never needs the English file next to the language of the page.
 */
export async function loadTranslations(language: SupportedLanguage): Promise<Translations> {
  const english = (await import(`@/locales/en.json`)).default
  if (language === 'en') return english as unknown as Translations
  try {
    const source = (await import(`@/locales/${language}.json`)).default
    const known = filled.get(language)
    if (known && known.source === source) return known.texts
    const texts = fillWithEnglish(
      source as Tree,
      english as unknown as Tree,
    ) as unknown as Translations
    filled.set(language, { source, texts })
    return texts
  } catch (error) {
    console.error(`Failed to load translations for ${language}:`, error)
    return english as unknown as Translations
  }
}

/**
 * Get nested translation value from object using dot notation
 */
export function getTranslationValue(translations: Translations, key: string): string {
  const keys = key.split('.')
  let value: any = translations

  for (const k of keys) {
    value = value?.[k]
  }

  return typeof value === 'string' ? value : key
}
