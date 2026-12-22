import type { TocItem } from '@/lib/publish/article-body'

export type ArticleTheme = 'magazine' | 'essay' | 'note'

export const ARTICLE_THEMES: readonly ArticleTheme[] = ['magazine', 'essay', 'note']

/** Everything the article layout needs. Build it with buildArticleData (published note or draft preview). */
export interface ArticleData {
  title: string
  /** Standfirst: the AI summary of a published snapshot, or any short lead-in. */
  dek?: string
  /** Short opening quotation (essay mood). */
  epigraph?: string
  coverImage?: { src: string; alt: string }
  author?: { name: string; image?: string | null }
  publishedAt?: Date
  updatedAt?: Date
  readingMinutes: number
  /** Processed AND sanitised HTML (prepareArticleBody). */
  bodyHtml: string
  toc: TocItem[]
  /** Language / direction of the NOTE, not of the visitor. */
  lang: string
  dir: 'ltr' | 'rtl'
  theme: ArticleTheme
  keyPoints?: string[]
  pullQuote?: string
  slug: string
  reportUrl: string
  isStale?: boolean
  /** Meta description: dek, else a clean excerpt. */
  description: string
  /** Absolute-able URL of the picture to share (cover, else first picture of the body). */
  socialImage?: string
  /** Title / description chosen for search engines and link previews; they replace the title and description above there. */
  seoTitle?: string
  seoDescription?: string
  /** Search engines may list the page (default false: noindex). */
  indexable?: boolean
  /** Public path of the page when it is not /p/<slug> (a note of a notebook site: /c/<site>/<note>). */
  canonicalPath?: string
  /** Set when the article is a page of a notebook site: the header links back to the site. */
  site?: { name: string; homePath: string }
}

export type { TocItem }

/** publishedTemplate (legacy) → visual mood. */
export function themeForTemplate(template: string | null | undefined): ArticleTheme {
  if (template === 'magazine') return 'magazine'
  if (template === 'essay') return 'essay'
  return 'note'
}
