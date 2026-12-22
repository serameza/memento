import { prepareArticleBody, fillToggleLabel } from '@/lib/publish/article-body'
import { resolveArticleLanguage } from '@/lib/publish/article-language'
import { getArticleLabels } from '@/lib/publish/article-labels'
import {
  estimateReadingMinutes,
  frenchSpacing,
  frenchSpacingHtml,
  leadText,
  makeExcerpt,
} from '@/lib/publish/article-text'
import { themeForTemplate, type ArticleData, type ArticleTheme } from '@/lib/publish/article-types'
import { parsePublishedMeta, type PublishedMeta } from '@/lib/publish/published-meta'

/** The part of a Note the article needs. A published note, or a draft being previewed. */
interface ArticleNoteInput {
  title?: string | null
  /** The live content of the note (HTML). */
  content?: string | null
  /** Published snapshot (HTML, possibly with the legacy wrapper). When set it wins over `content`. */
  publishedContent?: string | null
  publishedTemplate?: string | null
  /** Note.publishedMeta (Json): standfirst, cover choice, SEO. Parsed tolerantly. */
  publishedMeta?: unknown
  publishedAt?: Date | string | null
  updatedAt?: Date | string | null
  createdAt?: Date | string | null
  /** Note.language, when detected. */
  language?: string | null
  user?: { name?: string | null; image?: string | null } | null
}

interface BuildArticleOptions {
  slug: string
  /** Force a mood; default: derived from publishedTemplate. */
  theme?: ArticleTheme
  isStale?: boolean
  /** Editorial layer supplied directly (AI rewrite, preview) — wins over what a legacy snapshot carries. */
  overrides?: { dek?: string; epigraph?: string; keyPoints?: string[]; pullQuote?: string }
  /** Page settings supplied directly (preview with unsaved settings) — replaces `note.publishedMeta`. */
  meta?: PublishedMeta
  /** Draft preview: do not use the published snapshot, render `content`. */
  ignoreSnapshot?: boolean
  /** A page of a notebook site: its own address, report page and link back to the site. */
  canonicalPath?: string
  reportUrl?: string
  site?: { name: string; homePath: string }
}

function toDate(value: Date | string | null | undefined): Date | undefined {
  if (!value) return undefined
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? undefined : d
}

function firstBodyImage(html: string): string | undefined {
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i)
  return m?.[1]?.replace(/&amp;/g, '&')
}

/**
 * Note → ArticleData. Server side: runs the processing pipeline once (math, blocks, DOMPurify, headings),
 * detects the language of the note and prepares the strings. Use it for the public page and, later,
 * for a preview route (pass the draft as `content` with `ignoreSnapshot`).
 */
export async function buildArticleData(
  note: ArticleNoteInput,
  options: BuildArticleOptions,
): Promise<ArticleData> {
  const useSnapshot = !options.ignoreSnapshot && Boolean(note.publishedContent)
  const source = (useSnapshot ? note.publishedContent : note.content) || ''
  const rawTitle = (note.title || '').trim()

  const meta = options.meta ?? parsePublishedMeta(note.publishedMeta)
  const prepared = prepareArticleBody(source, { title: rawTitle, cover: meta.cover })
  const { lang, dir } = resolveArticleLanguage(note.language, prepared.plainText, rawTitle)
  const labels = await getArticleLabels(lang)

  const french = lang === 'fr' || lang.startsWith('fr-')
  const typo = (t: string | undefined) => (t && french ? frenchSpacing(t) : t)
  const bodyHtml = fillToggleLabel(
    french ? frenchSpacingHtml(prepared.html) : prepared.html,
    labels.details,
  )
  const dek = typo(options.overrides?.dek?.trim() || meta.dek || prepared.dek)
  const keyPoints = options.overrides?.keyPoints?.length
    ? options.overrides.keyPoints
    : prepared.keyPoints
  const description = dek
    ? makeExcerpt(dek, 160)
    : makeExcerpt(leadText(bodyHtml) || prepared.plainText, 155)

  const authorName = note.user?.name?.trim()
  return {
    title: typo(rawTitle) || labels.untitled,
    dek,
    epigraph: typo(options.overrides?.epigraph?.trim() || prepared.epigraph),
    coverImage: prepared.cover,
    author: authorName ? { name: authorName, image: note.user?.image ?? null } : undefined,
    publishedAt: toDate(note.publishedAt) ?? toDate(note.createdAt),
    // a snapshot is as old as its publication: the live note's edit date says nothing about it
    updatedAt: useSnapshot ? undefined : toDate(note.updatedAt),
    readingMinutes: estimateReadingMinutes(prepared.plainText),
    bodyHtml,
    toc: prepared.toc,
    lang,
    dir,
    theme: options.theme ?? themeForTemplate(note.publishedTemplate),
    keyPoints,
    pullQuote: typo(options.overrides?.pullQuote?.trim() || prepared.pullQuote),
    slug: options.slug,
    reportUrl: options.reportUrl ?? `/p/${encodeURIComponent(options.slug)}/report`,
    isStale: options.isStale,
    description,
    socialImage: prepared.cover?.src ?? firstBodyImage(bodyHtml),
    seoTitle: meta.seoTitle,
    seoDescription: meta.seoDescription,
    indexable: meta.indexable === true,
    canonicalPath: options.canonicalPath,
    site: options.site,
  }
}
