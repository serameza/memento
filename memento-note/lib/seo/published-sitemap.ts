import type { MetadataRoute } from 'next'
import { absoluteUrl } from '@/lib/seo/site'
import { parsePublishedMeta } from '@/lib/publish/published-meta'
import { parseSiteSnapshot } from '@/lib/publish/site-types'

interface PublishedSitemapRow {
  publicSlug: string | null
  isPublic: boolean
  trashedAt: Date | null
  publishedAt: Date | null
  publishedMeta: unknown
  publishedTemplate?: string | null
}

/** A published note is listed for search engines only when its author ticked « visible in search engines ». */
export function isListedInSitemap(row: PublishedSitemapRow): boolean {
  return Boolean(
    row.publicSlug &&
    row.isPublic &&
    !row.trashedAt &&
    row.publishedTemplate !== 'interactive-page' &&
    parsePublishedMeta(row.publishedMeta).indexable === true,
  )
}

export function publishedSitemapEntries(rows: PublishedSitemapRow[]): MetadataRoute.Sitemap {
  return rows.filter(isListedInSitemap).map((row) => ({
    url: absoluteUrl(`/p/${encodeURIComponent(row.publicSlug!)}`),
    lastModified: row.publishedAt ?? undefined,
    changeFrequency: 'monthly' as const,
    priority: 0.5,
  }))
}

interface SiteSitemapRow {
  slug: string
  isPublic: boolean
  publishedAt: Date | null
  snapshot: unknown
  notebookTrashedAt?: Date | null
}

/** A notebook site is listed only when it is online, has a snapshot and its owner ticked « visible in search engines ». */
export function isSiteListedInSitemap(row: SiteSitemapRow): boolean {
  if (!row.slug || !row.isPublic || row.notebookTrashedAt) return false
  const snapshot = parseSiteSnapshot(row.snapshot)
  return Boolean(snapshot && snapshot.indexable && snapshot.notes.length > 0)
}

/** The home of each listed site, then each of its note pages. */
export function siteSitemapEntries(rows: SiteSitemapRow[]): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = []
  for (const row of rows) {
    if (!isSiteListedInSitemap(row)) continue
    const snapshot = parseSiteSnapshot(row.snapshot)!
    const base = `/c/${encodeURIComponent(row.slug)}`
    const lastModified = row.publishedAt ?? undefined
    entries.push({
      url: absoluteUrl(base),
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.6,
    })
    for (const note of snapshot.notes) {
      entries.push({
        url: absoluteUrl(`${base}/${encodeURIComponent(note.slug)}`),
        lastModified,
        changeFrequency: 'monthly',
        priority: 0.5,
      })
    }
  }
  return entries
}
