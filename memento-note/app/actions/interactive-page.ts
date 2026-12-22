'use server'

import { getPageLabels, type PageLabels } from '@/lib/interactive-page/labels'

/** Interface strings of an interactive page in the language of the PAGE (public, no user data). */
export async function fetchPageLabels(lang: string): Promise<PageLabels> {
  return getPageLabels(typeof lang === 'string' ? lang.slice(0, 8) : 'en')
}

/**
 * Language the page must be written in: the NOTE's language (detected from its text), never the
 * interface language of the author. Falls back to `fallback` when the text is too short to tell.
 */
export async function resolvePageLanguage(html: string, fallback: string): Promise<string> {
  const { htmlToPlainText } = await import('@/lib/publish/article-text')
  const { resolveArticleLanguage, normalizeLanguageCode } =
    await import('@/lib/publish/article-language')
  const text = htmlToPlainText(typeof html === 'string' ? html.slice(0, 20_000) : '')
  if (text.split(/\s+/).filter(Boolean).length < 8) return normalizeLanguageCode(fallback) ?? 'en'
  return resolveArticleLanguage(null, text).lang
}
