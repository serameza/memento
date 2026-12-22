import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { ArticleView } from '@/components/publish/article'
import { buildArticleData } from '@/components/publish/article/build-article-data'
import { ARTICLE_THEMES, type ArticleTheme } from '@/lib/publish/article-types'
import { extractNoteImages } from '@/lib/publish/note-images'
import { parsePublishedMeta } from '@/lib/publish/published-meta'
import { getServerTranslator } from '@/lib/i18n/server-translator'

// Always rendered from the current note and the settings in the URL: never cached, never indexed.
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
 * Owner-only preview of a note as it would be published: the CURRENT content of the note with the
 * settings of the publish dialog (not saved yet) passed in the query: ?theme=&dek=&cover=.
 * It runs the same pipeline as /p/<slug> (buildArticleData + ArticleView), ignoring any older snapshot.
 */
export default async function PublishPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ noteId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ noteId }, query, session] = await Promise.all([params, searchParams, auth()])
  if (!session?.user?.id) notFound()

  const note = await prisma.note.findFirst({
    where: { id: noteId, userId: session.user.id, trashedAt: null },
    select: {
      id: true,
      title: true,
      content: true,
      language: true,
      publicSlug: true,
      publishedTemplate: true,
      publishedMeta: true,
      publishedAt: true,
      createdAt: true,
      user: { select: { name: true, image: true } },
    },
  })
  if (!note) notFound()

  const themeParam = first(query.theme)
  const theme: ArticleTheme = (ARTICLE_THEMES as readonly string[]).includes(themeParam ?? '')
    ? (themeParam as ArticleTheme)
    : 'note'

  // Only the settings that change what the page looks like; a cover that is not one of the note's pictures is ignored.
  const draft = parsePublishedMeta({ dek: first(query.dek), cover: first(query.cover) })
  if (draft.cover && draft.cover !== 'auto' && draft.cover !== 'none') {
    if (!extractNoteImages(note.content).some((img) => img.src === draft.cover))
      draft.cover = 'auto'
  }

  const data = await buildArticleData(
    { ...note, publishedAt: new Date() },
    { slug: note.publicSlug || 'preview', theme, meta: draft, ignoreSnapshot: true },
  )

  return <ArticleView data={data} />
}
