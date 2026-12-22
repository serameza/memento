import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { InteractivePublishedPage } from '@/components/interactive-page/interactive-published-page'
import { ArticleView } from '@/components/publish/article'
import { loadPublishedPage } from '@/components/publish/article/load-published-article'
import { buildArticleJsonLd, buildArticleMetadata } from '@/lib/publish/article-metadata'

export const revalidate = 60

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const page = await loadPublishedPage(slug)
  if (!page) return { title: '404 — Memento', robots: { index: false, follow: false } }
  if (page.kind === 'interactive') return { title: `${page.title || 'Page'} — Memento` }
  return buildArticleMetadata(page.data)
}

export default async function PublishedNotePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const page = await loadPublishedPage(slug)
  if (!page) notFound()

  if (page.kind === 'interactive') {
    return (
      <InteractivePublishedPage
        publishedContent={page.publishedContent}
        isStale={page.isStale}
        slug={slug}
        author={page.author}
        publishedAt={page.publishedAt}
      />
    )
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: buildArticleJsonLd(page.data) }}
      />
      <ArticleView data={page.data} />
    </>
  )
}
