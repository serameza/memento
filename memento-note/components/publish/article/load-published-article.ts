import { cache } from 'react'
import { getPublishedNote } from '@/app/actions/notes-publishing'
import { computePublishedSourceHash } from '@/lib/publish/template-render'
import { isInteractivePageTemplate } from '@/lib/publish/types'
import { buildArticleData } from './build-article-data'
import type { ArticleData } from '@/lib/publish/article-types'

type PublishedPage =
  | {
      kind: 'interactive'
      publishedContent: string
      isStale: boolean
      title: string
      author?: { name: string; image: string | null }
      publishedAt: Date | null
    }
  | { kind: 'article'; data: ArticleData }

/** One load per request, shared by generateMetadata and the page. */
export const loadPublishedPage = cache(async (slug: string): Promise<PublishedPage | null> => {
  const note = await getPublishedNote(slug)
  if (!note) return null

  const isStale = Boolean(
    note.publishedSourceHash &&
    computePublishedSourceHash(note.content || '') !== note.publishedSourceHash,
  )

  if (isInteractivePageTemplate(note.publishedTemplate) && note.publishedContent) {
    return {
      kind: 'interactive',
      publishedContent: note.publishedContent,
      isStale,
      title: note.title || '',
      author: note.user?.name?.trim()
        ? { name: note.user.name.trim(), image: note.user.image ?? null }
        : undefined,
      publishedAt: note.publishedAt ?? note.createdAt ?? null,
    }
  }

  // The public article is a moderated snapshot; whether the author has edited the note since is the
  // author's business (publish dialog), not something to announce to readers. Interactive pages keep their notice.
  const data = await buildArticleData(note, { slug })
  return { kind: 'article', data }
})
