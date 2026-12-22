import { detect } from 'tinyld'

/** UI languages the app ships translations for. */
export const ARTICLE_UI_LANGUAGES = [
  'en',
  'fr',
  'de',
  'es',
  'it',
  'pt',
  'nl',
  'pl',
  'ru',
  'ar',
  'fa',
  'hi',
  'ja',
  'ko',
  'zh',
] as const
type ArticleUiLanguage = (typeof ARTICLE_UI_LANGUAGES)[number]

const RTL_LANGUAGES = new Set(['fa', 'ar', 'he', 'ur', 'ps', 'sd', 'ug', 'yi', 'ckb', 'dv'])

const ISO3_TO_ISO1: Record<string, string> = {
  fra: 'fr',
  eng: 'en',
  spa: 'es',
  deu: 'de',
  fas: 'fa',
  pes: 'fa',
  por: 'pt',
  ita: 'it',
  rus: 'ru',
  zho: 'zh',
  jpn: 'ja',
  kor: 'ko',
  ara: 'ar',
  hin: 'hi',
  nld: 'nl',
  pol: 'pl',
  tur: 'tr',
  heb: 'he',
}

export function normalizeLanguageCode(code: string | null | undefined): string | null {
  if (!code) return null
  const base = code.trim().toLowerCase().split(/[-_]/)[0]
  if (!base || base === 'unknown' || base === 'und') return null
  if (base.length === 3) return ISO3_TO_ISO1[base] ?? null
  return /^[a-z]{2}$/.test(base) ? base : null
}

export function isRtlLanguage(lang: string): boolean {
  return RTL_LANGUAGES.has(lang)
}

/** The language the interface strings are shown in: the article language when we have it, English otherwise. */
export function uiLanguageFor(lang: string): ArticleUiLanguage {
  return (ARTICLE_UI_LANGUAGES as readonly string[]).includes(lang)
    ? (lang as ArticleUiLanguage)
    : 'en'
}

/**
 * Language and direction of an article, from the NOTE (stored detection first, then the text) —
 * never from the visitor's browser.
 */
export function resolveArticleLanguage(
  storedLanguage: string | null | undefined,
  plainText: string,
  title = '',
): { lang: string; dir: 'ltr' | 'rtl' } {
  let lang = normalizeLanguageCode(storedLanguage)
  const sample = `${title}. ${plainText}`.slice(0, 3000)
  if (!lang) {
    try {
      lang = normalizeLanguageCode(detect(sample))
    } catch {
      lang = null
    }
  }
  if (!lang) {
    // Script heuristic when the detector has no opinion.
    const rtl = (sample.match(/[֐-ࣿﭐ-﷿ﹰ-﻿]/g) ?? []).length
    lang = rtl > sample.length / 4 ? 'fa' : 'en'
  }
  // Persian is sometimes detected as Arabic: these four letters exist only in Persian.
  if (lang === 'ar' && /[پچژگ]/.test(sample)) lang = 'fa'
  return { lang, dir: isRtlLanguage(lang) ? 'rtl' : 'ltr' }
}
