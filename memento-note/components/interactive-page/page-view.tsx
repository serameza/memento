'use client'

import Link from 'next/link'
import { MadeWithMemento } from '@/components/publish/made-with-memento'
import { useId } from 'react'
import '@/components/publish/article/article.css'
import './interactive-page.css'
import { ArticleEnhance } from '@/components/publish/article/article-enhance'
import { ArticleProgress } from '@/components/publish/article/article-progress'
import { CopyLinkButton } from '@/components/publish/article/copy-link-button'
import { IntentBadge, PageBlockView } from '@/components/interactive-page/page-blocks'
import { MathText } from '@/components/interactive-page/math-text'
import { PageContextProvider } from '@/components/interactive-page/page-context'
import { PageMd } from '@/components/interactive-page/page-md'
import type { PageSpecV1 } from '@/lib/interactive-page'
import type { PageLabels } from '@/lib/interactive-page/labels'
import { isRtlLanguage } from '@/lib/publish/article-language'
import { fillLabel, type ArticleLabels } from '@/lib/publish/article-labels'
import { cn } from '@/lib/utils'

const MIN_TOC_ENTRIES = 3
const WIDE_BLOCKS = new Set([
  'demo',
  'sim',
  'steps',
  'chart',
  'table',
  'quiz',
  'flashcards',
  'exercise',
  'timeline',
  'checklist',
  'stats',
  'image',
])

/** What the public page knows beyond the spec: who wrote it, when, where to report it. */
export type PageChrome = {
  articleLabels: ArticleLabels
  author?: { name: string; image?: string | null }
  publishedAt?: string
  updatedAt?: string
  readingMinutes: number
  formattedPublished?: string
  formattedUpdated?: string
  formattedReading: string
  reportUrl?: string
  isStale?: boolean
  /** Unique per published page — scopes what the reader ticks. */
  storageScope: string
}

type PageViewProps = {
  page: PageSpecV1
  labels?: PageLabels
  /** interactive = hydrate demo players; static = final-state only (SSR/noscript) */
  demoMode?: 'interactive' | 'static'
  /** Public page chrome (top bar, byline, footer). Absent = embedded preview (author's dialog). */
  chrome?: PageChrome
  className?: string
}

/**
 * PageView — an interactive page, rendered as a sibling of the published article
 * (same shell, fonts, palette, contents, footer) with interactive blocks in the body.
 */
export function PageView({
  page,
  labels,
  demoMode = 'interactive',
  chrome,
  className,
}: PageViewProps) {
  const uid = useId().replace(/:/g, '')
  const dir = isRtlLanguage(page.lang) ? 'rtl' : 'ltr'
  const embed = !chrome
  const sectionDomId = (id: string) => `ip-${embed ? `${uid}-` : ''}${id}`
  const showToc = page.sections.length >= MIN_TOC_ENTRIES
  const al = chrome?.articleLabels
  const initial = chrome?.author ? Array.from(chrome.author.name.trim())[0]?.toUpperCase() : ''

  const toc = (
    <ol className="article-toc-list">
      {page.sections.map((s) => (
        <li key={s.id} className="article-toc-item" data-level="2">
          <a className="article-toc-link" href={`#${sectionDomId(s.id)}`}>
            <MathText text={s.title} />
          </a>
        </li>
      ))}
    </ol>
  )

  return (
    <PageContextProvider
      labels={labels}
      lang={page.lang}
      storageScope={chrome?.storageScope ?? `preview:${page.id}`}
    >
      <div
        className={cn('article-root ip-root', embed && 'article-embed ip-embed', className)}
        data-theme="magazine"
        data-page-id={page.id}
        lang={page.lang}
        dir={dir}
      >
        {!embed ? (
          <>
            <ArticleEnhance
              ids={showToc ? page.sections.map((s) => sectionDomId(s.id)) : []}
              lang={page.lang}
              dir={dir}
            />
            <ArticleProgress />
            <header className="article-nav">
              <Link className="article-brand" href="/" prefetch={false}>
                Memento
              </Link>
              <CopyLinkButton
                className="article-pill"
                label={al!.copyLink}
                copiedLabel={al!.linkCopied}
              />
            </header>
          </>
        ) : null}

        <article className="article ip-article">
          <header className="article-header">
            <MathText as="h1" className="article-title" text={page.hero.title} />
            {page.hero.subtitle ? (
              <MathText as="p" className="article-dek" text={page.hero.subtitle} />
            ) : null}
            {chrome ? (
              <div className="article-byline">
                {chrome.author ? (
                  <span className="article-author">
                    {chrome.author.image ? (
                      <img
                        className="article-avatar"
                        src={chrome.author.image}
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
                    <span className="article-author-name">
                      {fillLabel(al!.by, { name: chrome.author.name })}
                    </span>
                  </span>
                ) : null}
                <span className="article-meta">
                  {chrome.publishedAt && chrome.formattedPublished ? (
                    <time dateTime={chrome.publishedAt}>
                      {fillLabel(al!.publishedOn, { date: chrome.formattedPublished })}
                    </time>
                  ) : null}
                  <span>{chrome.formattedReading}</span>
                </span>
              </div>
            ) : null}
          </header>

          <div className="article-content ip-content">
            <div className="article-main">
              {showToc ? (
                <details className="article-toc-mobile">
                  <summary>{al?.toc ?? labels?.overview}</summary>
                  <nav aria-label={al?.toc}>{toc}</nav>
                </details>
              ) : null}

              {page.overview ? (
                <section className="ip-overview" aria-label={labels?.overview}>
                  <p className="ip-eyebrow">{labels?.overview}</p>
                  <PageMd md={page.overview.lead} className="ip-lead" />
                  {page.overview.cards.length > 0 ? (
                    <div className="ip-cards">
                      {page.overview.cards.map((card) => (
                        <div key={card.badge + card.title} className="ip-card">
                          <IntentBadge label={card.badge} intent={card.intent} />
                          <MathText as="h3" className="ip-card-title" text={card.title} />
                          <PageMd md={card.body} className="ip-card-body" />
                        </div>
                      ))}
                    </div>
                  ) : null}
                </section>
              ) : null}

              {page.sections.map((section) => (
                <section key={section.id} id={sectionDomId(section.id)} className="ip-section">
                  <MathText as="h2" className="ip-h2" text={section.title} />
                  {section.blocks.map((block, bi) => (
                    <div
                      key={`${section.id}-${bi}`}
                      className={cn('ip-block', WIDE_BLOCKS.has(block.type) && 'is-wide')}
                      data-block={block.type}
                    >
                      <PageBlockView block={block} demoMode={demoMode} />
                    </div>
                  ))}
                </section>
              ))}

              {page.footer ? <MathText as="p" className="ip-footnote" text={page.footer} /> : null}
            </div>

            {showToc ? (
              <aside className="article-aside">
                <nav className="article-toc" aria-label={al?.toc}>
                  <p className="article-toc-label">{al?.toc}</p>
                  {toc}
                </nav>
              </aside>
            ) : null}
          </div>

          {chrome ? (
            <footer className="article-footer">
              <MadeWithMemento label={al!.writtenWith} />
              <div className="article-footer-row">
                <CopyLinkButton
                  className="article-link-button"
                  label={al!.copyLink}
                  copiedLabel={al!.linkCopied}
                />
                {chrome.reportUrl ? (
                  <a className="article-link-button" href={chrome.reportUrl}>
                    <span className="article-flag" aria-hidden="true" />
                    {al!.report}
                  </a>
                ) : null}
              </div>
              {/* Hosting (DSA art. 6): the author answers for the page, the publisher only hosts it. */}
              <p className="article-disclaimer">{al!.authorDisclaimer}</p>
              {chrome.isStale ? <p className="article-stale">{al!.staleNotice}</p> : null}
            </footer>
          ) : null}
        </article>
      </div>
    </PageContextProvider>
  )
}
