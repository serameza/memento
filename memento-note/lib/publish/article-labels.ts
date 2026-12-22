import { loadTranslations, type SupportedLanguage } from '@/lib/i18n/load-translations'
import { uiLanguageFor } from '@/lib/publish/article-language'

export const ARTICLE_LABEL_KEYS = [
  'readingTime',
  'copyLink',
  'linkCopied',
  'report',
  'authorDisclaimer',
  'toc',
  'publishedOn',
  'updatedOn',
  'writtenWith',
  'keyPoints',
  'details',
  'untitled',
  'by',
  'staleNotice',
  'siteKicker',
  'siteNotes',
  'siteTotalTime',
  'siteInNotebook',
  'sitePrevious',
  'siteNext',
  'siteAllNotes',
] as const
export type ArticleLabels = Record<(typeof ARTICLE_LABEL_KEYS)[number], string>

const EN_FALLBACK: ArticleLabels = {
  readingTime: '{minutes} min read',
  copyLink: 'Copy link',
  linkCopied: 'Link copied',
  report: 'Report',
  authorDisclaimer: 'Page published by a Memento user, who is solely responsible for it.',
  toc: 'Contents',
  publishedOn: 'Published on {date}',
  updatedOn: 'Updated on {date}',
  writtenWith: 'Written with Memento',
  keyPoints: 'Key points',
  details: 'Details',
  untitled: 'Untitled',
  by: 'By {name}',
  staleNotice: 'The original note has changed since this was published.',
  siteKicker: 'Notebook',
  siteNotes: 'Notes: {count}',
  siteTotalTime: '{minutes} min in total',
  siteInNotebook: 'In this notebook',
  sitePrevious: 'Previous',
  siteNext: 'Next',
  siteAllNotes: 'All notes of the notebook',
}

const cache = new Map<string, ArticleLabels>()

/** UI strings of the public article page, in the language of the NOTE (English when we have no translation). */
export async function getArticleLabels(lang: string): Promise<ArticleLabels> {
  const ui = uiLanguageFor(lang)
  const hit = cache.get(ui)
  if (hit) return hit
  const tr = await loadTranslations(ui as SupportedLanguage)
  const own = (tr as Record<string, unknown>).publicArticle as Partial<ArticleLabels> | undefined
  const labels = { ...EN_FALLBACK, ...(own ?? {}) }
  cache.set(ui, labels)
  return labels
}

export function fillLabel(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''))
}

export function formatArticleDate(date: Date, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang, { dateStyle: 'long' }).format(date)
  } catch {
    return new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(date)
  }
}

export function formatArticleNumber(n: number, lang: string): string {
  try {
    return new Intl.NumberFormat(lang).format(n)
  } catch {
    return String(n)
  }
}
