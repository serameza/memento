import type { MetadataRoute } from 'next'
import prisma from '@/lib/prisma'
import { publishedSitemapEntries, siteSitemapEntries } from '@/lib/seo/published-sitemap'

// Published notes and notebook sites whose author ticked « visible in search engines ».
// Read from the database: rendered on demand, refreshed hourly.
export const revalidate = 3600

const MAX_PUBLISHED = 5000
const MAX_SITES = 1000

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  try {
    const rows = await prisma.note.findMany({
      where: {
        isPublic: true,
        trashedAt: null,
        publicSlug: { not: null },
        publishedMeta: { path: ['indexable'], equals: true },
      },
      select: {
        publicSlug: true,
        isPublic: true,
        trashedAt: true,
        publishedAt: true,
        publishedMeta: true,
        publishedTemplate: true,
      },
      orderBy: { publishedAt: 'desc' },
      take: MAX_PUBLISHED,
    })
    let sites: MetadataRoute.Sitemap = []
    try {
      const siteRows = await prisma.notebookSite.findMany({
        where: {
          isPublic: true,
          notebook: { trashedAt: null },
          snapshot: { path: ['indexable'], equals: true },
        },
        select: { slug: true, isPublic: true, publishedAt: true, snapshot: true },
        orderBy: { publishedAt: 'desc' },
        take: MAX_SITES,
      })
      sites = siteSitemapEntries(siteRows)
    } catch (err) {
      console.error('[sitemap] published sites unavailable:', err)
    }
    return [...publishedSitemapEntries(rows), ...sites]
  } catch (err) {
    console.error('[sitemap] published notes unavailable:', err)
    return []
  }
}
