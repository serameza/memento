import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { SiteHome } from '@/components/publish/site/site-home'
import { ARTICLE_THEMES, type ArticleTheme } from '@/lib/publish/article-types'
import { buildSiteData } from '@/lib/publish/site-data'
import { SITE_MAX_NOTES, cleanSiteDescription } from '@/lib/publish/site-types'
import { deriveNoteSlug, uniqueNoteSlug } from '@/lib/publish/site-snapshot'
import { getServerTranslator } from '@/lib/i18n/server-translator'

// Always rendered from the current notes and the settings in the URL: never cached, never indexed.
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerTranslator()
  return {
    title: `${t('publishDialog.tabPreview')} — Memento`,
    robots: { index: false, follow: false, nocache: true },
  }
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

/**
 * Owner-only preview of the home page of a notebook site, with the settings of the publish dialog (not saved yet):
 * ?theme=&description=&ids=<note ids, comma separated, in reading order>. It renders the same SiteHome as /c/<slug>,
 * from the CURRENT notes of the notebook; the notes are not links.
 */
export default async function SitePreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ notebookId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ notebookId }, query, session] = await Promise.all([params, searchParams, auth()])
  if (!session?.user?.id) notFound()

  const notebook = await prisma.notebook.findFirst({
    where: { id: notebookId, userId: session.user.id, trashedAt: null },
    select: {
      name: true,
      icon: true,
      site: { select: { slug: true } },
      user: { select: { name: true, image: true } },
    },
  })
  if (!notebook) notFound()

  const themeParam = first(query.theme)
  const theme: ArticleTheme = (ARTICLE_THEMES as readonly string[]).includes(themeParam ?? '')
    ? (themeParam as ArticleTheme)
    : 'magazine'
  const ids = Array.from(
    new Set(
      (first(query.ids) ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ).slice(0, SITE_MAX_NOTES)

  const rows = ids.length
    ? await prisma.note.findMany({
        where: {
          id: { in: ids },
          notebookId,
          userId: session.user.id,
          trashedAt: null,
          isArchived: false,
        },
        select: { id: true, title: true, content: true },
      })
    : []
  const byId = new Map(rows.map((n) => [n.id, n]))
  const taken = new Set<string>()
  const notes = ids
    .map((id) => byId.get(id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n))
    .map((n) => ({
      noteId: n.id,
      slug: uniqueNoteSlug(deriveNoteSlug(n.title), taken),
      title: n.title || '',
      content: n.content || '',
      publishedAt: new Date(),
    }))

  const site = buildSiteData({
    slug: notebook.site?.slug || 'preview',
    name: notebook.name,
    icon: notebook.icon,
    description: cleanSiteDescription(first(query.description)),
    theme,
    author: notebook.user,
    notes,
  })

  return <SiteHome site={site} preview />
}
