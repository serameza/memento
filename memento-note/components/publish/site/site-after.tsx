import Link from 'next/link'
import './site.css'
import { getArticleLabels } from '@/lib/publish/article-labels'
import { uiLanguageFor } from '@/lib/publish/article-language'
import { siteNotePath, sitePath, type SiteData } from '@/lib/publish/site-data'

/**
 * Under a note of a site: previous / next note, then the list of the notebook ("In this notebook").
 * Rendered inside ArticleView (slot `after`), so it inherits the mood of the page.
 */
export async function SiteAfter({ site, index }: { site: SiteData; index: number }) {
  const labels = await getArticleLabels(site.lang)
  const uiLang = uiLanguageFor(site.lang)
  const chromeLang = uiLang !== site.lang ? uiLang : undefined
  const prev = index > 0 ? site.entries[index - 1] : undefined
  const next = index < site.entries.length - 1 ? site.entries[index + 1] : undefined

  return (
    <div className="site-after" lang={chromeLang}>
      {(prev || next) && (
        <nav className="site-pager" aria-label={labels.siteInNotebook}>
          {prev && (
            <Link
              className="site-pager-link site-pager-prev"
              href={siteNotePath(site.slug, prev.slug)}
              prefetch={false}
              rel="prev"
            >
              <span className="site-pager-label">
                <span className="article-arrow site-arrow-prev" aria-hidden="true" />
                {labels.sitePrevious}
              </span>
              <span
                className="site-pager-title"
                lang={prev.lang === site.lang ? undefined : prev.lang}
                dir={prev.lang === site.lang ? undefined : prev.dir}
              >
                {prev.title || labels.untitled}
              </span>
            </Link>
          )}
          {next && (
            <Link
              className="site-pager-link site-pager-next"
              href={siteNotePath(site.slug, next.slug)}
              prefetch={false}
              rel="next"
            >
              <span className="site-pager-label">
                {labels.siteNext}
                <span className="article-arrow" aria-hidden="true" />
              </span>
              <span
                className="site-pager-title"
                lang={next.lang === site.lang ? undefined : next.lang}
                dir={next.lang === site.lang ? undefined : next.dir}
              >
                {next.title || labels.untitled}
              </span>
            </Link>
          )}
        </nav>
      )}

      <section className="site-notebook" aria-labelledby="site-notebook-label">
        <div className="site-notebook-head">
          <h2 className="site-notebook-label" id="site-notebook-label">
            {labels.siteInNotebook}
          </h2>
          <Link className="site-notebook-home" href={sitePath(site.slug)} prefetch={false}>
            {labels.siteAllNotes}
            <span className="article-arrow" aria-hidden="true" />
          </Link>
        </div>
        <ol className="site-notebook-list">
          {site.entries.map((entry, i) => (
            <li key={entry.noteId}>
              <Link
                className="site-notebook-item"
                href={siteNotePath(site.slug, entry.slug)}
                prefetch={false}
                aria-current={i === index ? 'page' : undefined}
                lang={entry.lang === site.lang ? undefined : entry.lang}
                dir={entry.lang === site.lang ? undefined : entry.dir}
              >
                <span className="site-notebook-num" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="site-notebook-title">{entry.title || labels.untitled}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
