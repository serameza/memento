import { cache } from 'react'
import prisma from '@/lib/prisma'
import { buildArticleData } from '@/components/publish/article/build-article-data'
import { buildSiteData, siteNotePath, sitePath, type SiteData } from '@/lib/publish/site-data'
import { deriveNoteSlug, uniqueNoteSlug } from '@/lib/publish/site-snapshot'
import { parseSiteSnapshot, siteThemeForTemplate } from '@/lib/publish/site-types'
import type { ArticleData } from '@/lib/publish/article-types'

/** One load per request, shared by generateMetadata and the page. Only a site that is online (and whose notebook is not in the trash) exists. */
export const loadPublishedSite = cache(async (slug: string): Promise<SiteData | null> => {
  const site = await prisma.notebookSite.findUnique({
    where: { slug },
    select: {
      slug: true,
      isPublic: true,
      publishedAt: true,
      template: true,
      description: true,
      selectedNoteIds: true,
      snapshot: true,
      notebook: {
        select: {
          id: true,
          name: true,
          icon: true,
          userId: true,
          trashedAt: true,
          user: { select: { name: true, image: true } },
        },
      },
    },
  })
  if (!site || !site.isPublic || site.notebook.trashedAt) return null

  const base = {
    slug: site.slug,
    name: site.notebook.name,
    icon: site.notebook.icon,
    author: site.notebook.user,
  }

  const snapshot = parseSiteSnapshot(site.snapshot)
  if (snapshot) {
    if (snapshot.notes.length === 0) return null
    return buildSiteData({
      ...base,
      description: snapshot.description,
      theme: snapshot.theme,
      indexable: snapshot.indexable,
      notes: snapshot.notes,
      publishedAt: site.publishedAt,
    })
  }

  // Published before snapshots: the live notes, as the site always showed them. Only the owner's own notes.
  let selected: string[] = []
  try {
    const parsed = JSON.parse(site.selectedNoteIds)
    if (Array.isArray(parsed))
      selected = parsed.filter((id): id is string => typeof id === 'string')
  } catch {
    selected = []
  }
  const live = await prisma.note.findMany({
    where: {
      notebookId: site.notebook.id,
      userId: site.notebook.userId,
      trashedAt: null,
      isArchived: false,
    },
    select: { id: true, title: true, content: true },
    orderBy: { order: 'asc' },
  })
  const byId = new Map(live.map((n) => [n.id, n]))
  const chosen = selected.length
    ? selected.map((id) => byId.get(id)).filter((n): n is NonNullable<typeof n> => Boolean(n))
    : live
  if (chosen.length === 0) return null
  const taken = new Set<string>()
  return buildSiteData({
    ...base,
    description: site.description,
    theme: siteThemeForTemplate(site.template),
    indexable: false,
    notes: chosen.map((n) => ({
      noteId: n.id,
      slug: uniqueNoteSlug(deriveNoteSlug(n.title), taken),
      title: n.title || '',
      content: n.content || '',
      publishedAt: site.publishedAt,
    })),
    publishedAt: site.publishedAt,
    legacy: true,
  })
})

interface PublishedSiteNote {
  site: SiteData
  index: number
  data: ArticleData
}

/** A note page of a site: the entry rendered by the article pipeline with the site's mood. */
export const loadPublishedSiteNote = cache(
  async (slug: string, noteSlug: string): Promise<PublishedSiteNote | null> => {
    const site = await loadPublishedSite(slug)
    if (!site) return null
    const index = site.entries.findIndex((e) => e.slug === noteSlug)
    if (index < 0) return null
    const entry = site.entries[index]
    const data = await buildArticleData(
      {
        title: entry.title,
        content: entry.content,
        publishedContent: entry.content,
        publishedAt: entry.publishedAt,
        language: entry.lang,
        user: site.author,
      },
      {
        slug: noteSlug,
        theme: site.theme,
        meta: { indexable: site.indexable },
        canonicalPath: siteNotePath(site.slug, noteSlug),
        reportUrl: `${sitePath(site.slug)}/report`,
        site: { name: site.name, homePath: sitePath(site.slug) },
      },
    )
    return { site, index, data }
  },
)
