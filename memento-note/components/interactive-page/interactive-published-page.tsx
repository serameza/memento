import { fraunces } from '@/components/publish/article/fonts'
import { PageView, type PageChrome } from '@/components/interactive-page/page-view'
import { prepareStoredPage } from '@/lib/interactive-page/prepare'
import { collectPageText } from '@/lib/interactive-page/page-text'
import { getPageLabels } from '@/lib/interactive-page/labels'
import {
  getArticleLabels,
  fillLabel,
  formatArticleDate,
  formatArticleNumber,
} from '@/lib/publish/article-labels'
import { estimateReadingMinutes } from '@/lib/publish/article-text'
import { plainText } from '@/lib/interactive-page/math-text'
import { AlertCircle } from 'lucide-react'
import { getServerTranslator } from '@/lib/i18n/server-translator'

type Props = {
  publishedContent: string
  isStale?: boolean
  slug: string
  author?: { name: string; image?: string | null }
  publishedAt?: Date | null
}

/**
 * Public page for an interactive page. Server component: it reads the stored PageSpecV1, loads the
 * interface strings in the language of the PAGE (never the visitor's) and hands everything to the
 * client renderer, wrapped in the article's shell so both kinds of published page look alike.
 */
export async function InteractivePublishedPage({
  publishedContent,
  isStale,
  slug,
  author,
  publishedAt,
}: Props) {
  const prepared = prepareStoredPage(publishedContent)
  if (!prepared.ok) {
    const t = await getServerTranslator()
    return (
      <div className="mx-auto flex max-w-lg gap-3 p-10 text-sm text-destructive">
        <AlertCircle className="h-5 w-5 shrink-0" />
        <p>{t('interactivePage.loadError')}</p>
      </div>
    )
  }
  const page = prepared.page
  const [labels, articleLabels] = await Promise.all([
    getPageLabels(page.lang),
    getArticleLabels(page.lang),
  ])

  const text = plainText(collectPageText(page).join(' '))
  // Reading time of the text + ~1 minute per interactive block the reader will want to play with
  const interactive = page.sections.reduce(
    (n, s) =>
      n +
      s.blocks.filter((b) => ['sim', 'demo', 'quiz', 'flashcards', 'exercise'].includes(b.type))
        .length,
    0,
  )
  const readingMinutes = estimateReadingMinutes(text) + interactive

  const chrome: PageChrome = {
    articleLabels,
    author: author?.name ? { name: author.name, image: author.image ?? null } : undefined,
    publishedAt: publishedAt?.toISOString(),
    formattedPublished: publishedAt ? formatArticleDate(publishedAt, page.lang) : undefined,
    readingMinutes,
    formattedReading: fillLabel(articleLabels.readingTime, {
      minutes: formatArticleNumber(readingMinutes, page.lang),
    }),
    reportUrl: `/p/${encodeURIComponent(slug)}/report`,
    isStale,
    storageScope: slug,
  }

  return (
    <div className={fraunces.variable}>
      <PageView page={page} labels={labels} chrome={chrome} demoMode="interactive" />
    </div>
  )
}
