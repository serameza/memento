import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { ArticleView } from '@/components/publish/article'
import { loadPublishedSiteNote } from '@/components/publish/site/load-published-site'
import { SiteAfter } from '@/components/publish/site/site-after'
import { buildArticleJsonLd, buildArticleMetadata } from '@/lib/publish/article-metadata'
import { SITE_NOT_FOUND_METADATA } from '@/lib/publish/site-metadata'

export const revalidate = 60

type Params = Promise<{ slug: string; noteSlug: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, noteSlug } = await params
  const page = await loadPublishedSiteNote(slug, noteSlug)
  return page ? buildArticleMetadata(page.data) : SITE_NOT_FOUND_METADATA
}

export default async function NotebookSiteNotePage({ params }: { params: Params }) {
  const { slug, noteSlug } = await params
  const page = await loadPublishedSiteNote(slug, noteSlug)
  if (!page) notFound()

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: buildArticleJsonLd(page.data) }}
      />
      <ArticleView data={page.data} after={<SiteAfter site={page.site} index={page.index} />} />
    </>
  )
}
