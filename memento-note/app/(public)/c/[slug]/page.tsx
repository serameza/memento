import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { SiteHome } from '@/components/publish/site/site-home'
import { loadPublishedSite } from '@/components/publish/site/load-published-site'
import {
  SITE_NOT_FOUND_METADATA,
  buildSiteJsonLd,
  buildSiteMetadata,
} from '@/lib/publish/site-metadata'

export const revalidate = 60

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const site = await loadPublishedSite(slug)
  return site ? buildSiteMetadata(site) : SITE_NOT_FOUND_METADATA
}

export default async function NotebookSitePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const site = await loadPublishedSite(slug)
  if (!site) notFound()

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: buildSiteJsonLd(site) }}
      />
      <SiteHome site={site} />
    </>
  )
}
