import {
  estimateReadingMinutes,
  htmlToPlainText,
  leadText,
  makeExcerpt,
} from '@/lib/publish/article-text'
import { resolveArticleLanguage } from '@/lib/publish/article-language'
import type { ArticleTheme } from '@/lib/publish/article-types'

export interface SiteEntry {
  noteId: string
  slug: string
  title: string
  /** Snapshot HTML of the note. */
  content: string
  excerpt: string
  readingMinutes: number
  lang: string
  dir: 'ltr' | 'rtl'
  publishedAt: Date
}

/** Everything the home page of a notebook site, and the navigation of its note pages, need. */
export interface SiteData {
  slug: string
  name: string
  /** An emoji chosen for the notebook, when there is one. */
  icon?: string
  description: string
  theme: ArticleTheme
  indexable: boolean
  author?: { name: string; image?: string | null }
  entries: SiteEntry[]
  /** Language / direction of the site: the one most of its notes are written in. */
  lang: string
  dir: 'ltr' | 'rtl'
  totalMinutes: number
  publishedAt?: Date
  /** Published before snapshots existed: rendered from the live notes. */
  legacy: boolean
}

interface SiteDataInput {
  slug: string
  name: string
  icon?: string | null
  description?: string | null
  theme: ArticleTheme
  indexable?: boolean
  author?: { name?: string | null; image?: string | null } | null
  notes: Array<{
    noteId: string
    slug: string
    title: string
    content: string
    publishedAt: Date | string
  }>
  publishedAt?: Date | string | null
  legacy?: boolean
}

const EMOJI = /\p{Extended_Pictographic}/u

/** Notebook.icon holds an emoji or the name of an icon of the app ('folder'): only an emoji means something on a public page. */
export function emojiIcon(icon: string | null | undefined): string | undefined {
  const value = icon?.trim()
  return value && EMOJI.test(value) && Array.from(value).length <= 8 ? value : undefined
}

function toDate(value: Date | string | null | undefined): Date | undefined {
  if (!value) return undefined
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? undefined : d
}

export function buildSiteData(input: SiteDataInput): SiteData {
  const entries: SiteEntry[] = input.notes.map((n) => {
    const plain = htmlToPlainText(n.content)
    const { lang, dir } = resolveArticleLanguage(null, plain, n.title)
    return {
      noteId: n.noteId,
      slug: n.slug,
      title: n.title.trim(),
      content: n.content,
      excerpt: makeExcerpt(leadText(n.content) || plain, 150),
      readingMinutes: estimateReadingMinutes(plain),
      lang,
      dir,
      publishedAt: toDate(n.publishedAt) ?? new Date(0),
    }
  })

  // the language most notes are written in; the first note decides a tie
  const counts = new Map<string, number>()
  for (const e of entries) counts.set(e.lang, (counts.get(e.lang) ?? 0) + 1)
  let lang = entries[0]?.lang
  let best = 0
  for (const [code, count] of counts) {
    if (count > best) {
      best = count
      lang = code
    }
  }
  const resolved = lang
    ? { lang, dir: entries.find((e) => e.lang === lang)!.dir }
    : resolveArticleLanguage(null, input.description ?? '', input.name)

  const authorName = input.author?.name?.trim()
  return {
    slug: input.slug,
    name: input.name.trim(),
    icon: emojiIcon(input.icon),
    description: (input.description ?? '').trim(),
    theme: input.theme,
    indexable: input.indexable === true,
    author: authorName ? { name: authorName, image: input.author?.image ?? null } : undefined,
    entries,
    lang: resolved.lang,
    dir: resolved.dir,
    totalMinutes: entries.reduce((sum, e) => sum + e.readingMinutes, 0),
    publishedAt: toDate(input.publishedAt),
    legacy: input.legacy === true,
  }
}

export function sitePath(slug: string): string {
  return `/c/${encodeURIComponent(slug)}`
}

export function siteNotePath(slug: string, noteSlug: string): string {
  return `/c/${encodeURIComponent(slug)}/${encodeURIComponent(noteSlug)}`
}
