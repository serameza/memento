import type { ReactNode } from 'react'
import Link from 'next/link'
import { MadeWithMemento } from '@/components/publish/made-with-memento'
import './article.css'
import { fraunces } from './fonts'
import { ArticleProgress } from './article-progress'
import { ArticleEnhance } from './article-enhance'
import { CopyLinkButton } from './copy-link-button'
import {
  getArticleLabels,
  fillLabel,
  formatArticleDate,
  formatArticleNumber,
} from '@/lib/publish/article-labels'
import { uiLanguageFor } from '@/lib/publish/article-language'
import { injectPullQuote } from '@/lib/publish/article-body'
import { isMeaningfulAlt } from '@/lib/publish/transform-editor-blocks'
import type { ArticleData } from '@/lib/publish/article-types'

const MIN_TOC_ENTRIES = 3
const DAY = 24 * 60 * 60 * 1000

function Toc({ data }: { data: ArticleData }) {
  return (
    <ol className="article-toc-list">
      {data.toc.map((item) => (
        <li key={item.id} className="article-toc-item" data-level={item.level}>
          <a className="article-toc-link" href={`#${item.id}`}>
            {item.text}
          </a>
        </li>
      ))}
    </ol>
  )
}

/**
 * The public article: one markup, three moods (data-theme = magazine | essay | note).
 * Server component — the only client code is the progress bar, the copy button and a small
 * invisible enhancer (active section in the contents, language/direction of the document).
 */
export async function ArticleView({
  data,
  after,
}: {
  data: ArticleData
  /** Rendered under the article, above its footer (the pages of a notebook site put their navigation there). */
  after?: ReactNode
}) {
  const labels = await getArticleLabels(data.lang)
  const uiLang = uiLanguageFor(data.lang)
  const chromeLang = uiLang !== data.lang ? uiLang : undefined
  const showToc = data.toc.length >= MIN_TOC_ENTRIES
  const bodyHtml = data.pullQuote ? injectPullQuote(data.bodyHtml, data.pullQuote) : data.bodyHtml

  const published = data.publishedAt
  const showUpdated = Boolean(
    data.updatedAt &&
    published &&
    !data.isStale &&
    data.updatedAt.getTime() - published.getTime() > DAY,
  )
  const author = data.author
  const initial = author ? Array.from(author.name.trim())[0]?.toUpperCase() : ''

  return (
    <div
      className={`article-root ${fraunces.variable}`}
      data-theme={data.theme}
      data-dropcap={
        data.theme === 'essay' && !/^(ar|fa|he|ja|ko|zh|hi|ur)$/.test(data.lang)
          ? 'true'
          : undefined
      }
      lang={data.lang}
      dir={data.dir}
    >
      <ArticleEnhance
        ids={showToc ? data.toc.map((t) => t.id) : []}
        lang={data.lang}
        dir={data.dir}
      />
      <ArticleProgress />

      <header className="article-nav" lang={chromeLang}>
        {data.site ? (
          <Link
            className="article-brand article-brand-site"
            href={data.site.homePath}
            prefetch={false}
          >
            {data.site.name}
          </Link>
        ) : (
          <Link className="article-brand" href="/" prefetch={false}>
            Memento
          </Link>
        )}
        <CopyLinkButton
          className="article-pill"
          label={labels.copyLink}
          copiedLabel={labels.linkCopied}
        />
      </header>

      <article className="article">
        <header className="article-header">
          <h1 className="article-title">{data.title}</h1>
          {data.epigraph && <p className="article-epigraph">{data.epigraph}</p>}
          {data.dek && <p className="article-dek">{data.dek}</p>}
          <div className="article-byline">
            {author && (
              <span className="article-author">
                {author.image ? (
                  <img
                    className="article-avatar"
                    src={author.image}
                    alt=""
                    width={32}
                    height={32}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="article-avatar article-avatar-fallback" aria-hidden="true">
                    {initial}
                  </span>
                )}
                <span className="article-author-name" lang={chromeLang}>
                  {fillLabel(labels.by, { name: author.name })}
                </span>
              </span>
            )}
            <span className="article-meta" lang={chromeLang}>
              {published && (
                <time dateTime={published.toISOString()}>
                  {fillLabel(labels.publishedOn, { date: formatArticleDate(published, data.lang) })}
                </time>
              )}
              <span>
                {fillLabel(labels.readingTime, {
                  minutes: formatArticleNumber(data.readingMinutes, data.lang),
                })}
              </span>
            </span>
          </div>
        </header>

        {data.coverImage && (
          <figure className="article-cover">
            <img
              src={data.coverImage.src}
              alt={data.coverImage.alt}
              loading="eager"
              decoding="async"
              fetchPriority="high"
            />
            {isMeaningfulAlt(data.coverImage.alt) && (
              <figcaption className="article-figure-caption">{data.coverImage.alt}</figcaption>
            )}
          </figure>
        )}

        <div className="article-content">
          <div className="article-main">
            {showToc && (
              <details className="article-toc-mobile" lang={chromeLang}>
                <summary>{labels.toc}</summary>
                <nav aria-label={labels.toc}>
                  <Toc data={data} />
                </nav>
              </details>
            )}

            {data.keyPoints && data.keyPoints.length > 0 && (
              <section
                className="article-keypoints"
                aria-label={labels.keyPoints}
                lang={chromeLang}
              >
                <p className="article-keypoints-label">{labels.keyPoints}</p>
                <ul>
                  {data.keyPoints.map((point, i) => (
                    <li key={i}>{point}</li>
                  ))}
                </ul>
              </section>
            )}

            <div
              className="article-body article-prose"
              dangerouslySetInnerHTML={{ __html: bodyHtml }}
            />
          </div>

          {showToc && (
            <aside className="article-aside" lang={chromeLang}>
              <nav className="article-toc" aria-label={labels.toc}>
                <p className="article-toc-label">{labels.toc}</p>
                <Toc data={data} />
              </nav>
            </aside>
          )}
        </div>

        {after}

        <footer className="article-footer" lang={chromeLang}>
          <MadeWithMemento label={labels.writtenWith} />
          <div className="article-footer-row">
            <CopyLinkButton
              className="article-link-button"
              label={labels.copyLink}
              copiedLabel={labels.linkCopied}
            />
            <a className="article-link-button" href={data.reportUrl}>
              <span className="article-flag" aria-hidden="true" />
              {labels.report}
            </a>
            {showUpdated && data.updatedAt && (
              <time className="article-updated" dateTime={data.updatedAt.toISOString()}>
                {fillLabel(labels.updatedOn, {
                  date: formatArticleDate(data.updatedAt, data.lang),
                })}
              </time>
            )}
          </div>
          {/* Hosting (DSA art. 6): the author answers for the page, the publisher only hosts it. */}
          <p className="article-disclaimer">{labels.authorDisclaimer}</p>
          {data.isStale && <p className="article-stale">{labels.staleNotice}</p>}
        </footer>
      </article>
    </div>
  )
}
