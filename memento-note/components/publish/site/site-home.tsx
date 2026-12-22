import Link from 'next/link'
import { MadeWithMemento } from '@/components/publish/made-with-memento'
import '@/components/publish/article/article.css'
import './site.css'
import { fraunces } from '@/components/publish/article/fonts'
import { ArticleEnhance } from '@/components/publish/article/article-enhance'
import { CopyLinkButton } from '@/components/publish/article/copy-link-button'
import { getArticleLabels, fillLabel, formatArticleNumber } from '@/lib/publish/article-labels'
import { uiLanguageFor } from '@/lib/publish/article-language'
import { siteNotePath, sitePath, type SiteData } from '@/lib/publish/site-data'

function twoDigits(n: number, lang: string): string {
  try {
    return new Intl.NumberFormat(lang, { minimumIntegerDigits: 2, useGrouping: false }).format(n)
  } catch {
    return String(n).padStart(2, '0')
  }
}

/**
 * Home page of a notebook site: its name, description, author and the notes as a table of contents, in order.
 * Same moods and tokens as the article page. `preview` (owner's preview in the publish dialog) keeps the
 * notes from being links: the preview shows the home, not the pages.
 */
export async function SiteHome({
  site,
  preview = false,
  reportUrl,
}: {
  site: SiteData
  preview?: boolean
  reportUrl?: string
}) {
  const labels = await getArticleLabels(site.lang)
  const uiLang = uiLanguageFor(site.lang)
  const chromeLang = uiLang !== site.lang ? uiLang : undefined
  const author = site.author
  const initial = author ? Array.from(author.name.trim())[0]?.toUpperCase() : ''
  const report = reportUrl ?? `${sitePath(site.slug)}/report`

  return (
    <div
      className={`article-root site-root ${fraunces.variable}`}
      data-theme={site.theme}
      lang={site.lang}
      dir={site.dir}
    >
      <ArticleEnhance ids={[]} lang={site.lang} dir={site.dir} />

      <header className="article-nav" lang={chromeLang}>
        <Link className="article-brand" href="/" prefetch={false}>
          Memento
        </Link>
        <CopyLinkButton
          className="article-pill"
          label={labels.copyLink}
          copiedLabel={labels.linkCopied}
        />
      </header>

      <main className="article site-main">
        <header className="article-header site-header">
          <p className="site-kicker" lang={chromeLang}>
            {labels.siteKicker}
          </p>
          <h1 className="article-title">{site.name}</h1>
          {site.description && <p className="article-dek">{site.description}</p>}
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
              <span>
                {fillLabel(labels.siteNotes, {
                  count: formatArticleNumber(site.entries.length, site.lang),
                })}
              </span>
              <span>
                {fillLabel(labels.siteTotalTime, {
                  minutes: formatArticleNumber(site.totalMinutes, site.lang),
                })}
              </span>
            </span>
          </div>
        </header>

        <nav className="site-contents" aria-label={labels.toc}>
          <p className="article-toc-label" lang={chromeLang}>
            {labels.toc}
          </p>
          <ol className="site-entries">
            {site.entries.map((entry, i) => {
              const sameLang = entry.lang === site.lang
              const body = (
                <>
                  <span className="site-entry-num" aria-hidden="true" dir={site.dir}>
                    {twoDigits(i + 1, site.lang)}
                  </span>
                  <span className="site-entry-title">{entry.title || labels.untitled}</span>
                  <span className="site-entry-meta" lang={chromeLang ?? site.lang} dir={site.dir}>
                    {fillLabel(labels.readingTime, {
                      minutes: formatArticleNumber(entry.readingMinutes, site.lang),
                    })}
                  </span>
                  {entry.excerpt && <span className="site-entry-excerpt">{entry.excerpt}</span>}
                </>
              )
              return (
                <li
                  key={entry.noteId}
                  lang={sameLang ? undefined : entry.lang}
                  dir={sameLang ? undefined : entry.dir}
                >
                  {preview ? (
                    <div className="site-entry">{body}</div>
                  ) : (
                    <Link
                      className="site-entry"
                      href={siteNotePath(site.slug, entry.slug)}
                      prefetch={false}
                    >
                      {body}
                    </Link>
                  )}
                </li>
              )
            })}
          </ol>
        </nav>

        <footer className="article-footer site-footer" lang={chromeLang}>
          <MadeWithMemento label={labels.writtenWith} />
          <div className="article-footer-row">
            <CopyLinkButton
              className="article-link-button"
              label={labels.copyLink}
              copiedLabel={labels.linkCopied}
            />
            {preview ? (
              <span className="article-link-button">
                <span className="article-flag" aria-hidden="true" />
                {labels.report}
              </span>
            ) : (
              <a className="article-link-button" href={report}>
                <span className="article-flag" aria-hidden="true" />
                {labels.report}
              </a>
            )}
          </div>
          {/* Hosting (DSA art. 6): the author answers for the page, the publisher only hosts it. */}
          <p className="article-disclaimer">{labels.authorDisclaimer}</p>
        </footer>
      </main>
    </div>
  )
}
