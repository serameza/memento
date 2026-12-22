import { NextRequest, NextResponse } from 'next/server'
import { generateText } from 'ai'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { getChatProvider } from '@/lib/ai/factory'
import { getSystemConfig } from '@/lib/config'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { noteToSource } from '@/lib/ai/note-source'
import { cleanOutput } from '@/lib/ai/services/paragraph-refactor.service'
import { structuredMarkdownToNoteHtml, wordCoverage } from '@/lib/ai/structure-note'
import {
  ARTICLE_MIN_COVERAGE,
  buildArticleDraftPrompt,
  looksLikeArticle,
  parseArticleDraft,
  type ArticleDraft,
} from '@/lib/ai/article-draft'
import { ARTICLE_THEMES, type ArticleTheme } from '@/lib/publish/article-types'
import { runWithAiUsage } from '@/lib/ai/usage/context'

const MIN_WORDS = 20
const MAX_WORDS = 6000

class ContentLostError extends Error {}

/**
 * POST { noteId, theme } → { noteId }: the model rewrites the note into a web article and the result is
 * saved as a NEW note (same user and notebook, title = the article's title, standfirst and mood kept as publication
 * settings, not published). The original note is never touched.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const userId = session.user.id
    if (!(await hasUserAiConsent())) return aiConsentForbiddenResponse()

    const body = await request.json().catch(() => ({}))
    const noteId = typeof body.noteId === 'string' ? body.noteId : ''
    if (!noteId) return NextResponse.json({ error: 'noteId required' }, { status: 400 })
    const theme: ArticleTheme = (ARTICLE_THEMES as readonly string[]).includes(body.theme)
      ? body.theme
      : 'note'

    const note = await prisma.note.findFirst({
      where: { id: noteId, userId, trashedAt: null },
      select: { id: true, title: true, content: true, notebookId: true, language: true },
    })
    if (!note) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const source = noteToSource(note.content || '', { maxChars: 200_000 })
    if (source.wordCount < MIN_WORDS) {
      return NextResponse.json(
        { errorKey: 'ai.wordCountMin', params: { min: MIN_WORDS, current: source.wordCount } },
        { status: 400 },
      )
    }
    if (source.wordCount > MAX_WORDS) {
      return NextResponse.json(
        { errorKey: 'ai.wordCountMax', params: { max: MAX_WORDS, current: source.wordCount } },
        { status: 400 },
      )
    }

    const config = await getSystemConfig()
    const provider = getChatProvider(config)
    const system = buildArticleDraftPrompt(theme)
    const prompt = `${note.title?.trim() ? `Note title: ${note.title.trim()}\n\n` : ''}${source.text}`

    const draft = await runWithAiUsage({ userId, feature: 'publish_enhance' }, async () => {
      let best: { draft: ArticleDraft; coverage: number } | null = null
      for (let attempt = 0; attempt < 2; attempt++) {
        const reminder =
          attempt === 0
            ? ''
            : '\n\nIMPORTANT: your previous answer left out parts of the note. Rewrite the article again and make sure EVERY idea, fact, figure, name, link and picture of the note appears in it, in your own connected prose.'
        const { text } = await generateText({
          model: provider.getModel(),
          system: system + reminder,
          prompt,
          temperature: 0.4,
        })
        const parsed = parseArticleDraft(cleanOutput(text, 'markdown'), note.title?.trim() || '')
        if (!looksLikeArticle(parsed)) continue
        const coverage = wordCoverage(
          source.text,
          `${parsed.title}\n${parsed.dek}\n${parsed.markdown}`,
        )
        if (!best || coverage > best.coverage) best = { draft: parsed, coverage }
        if (coverage >= ARTICLE_MIN_COVERAGE) break
      }
      if (!best || best.coverage < ARTICLE_MIN_COVERAGE) throw new ContentLostError()
      return best.draft
    })

    const html = structuredMarkdownToNoteHtml(draft.markdown, source.images)
    const created = await prisma.note.create({
      data: {
        title: draft.title || note.title || null,
        content: html,
        userId,
        notebookId: note.notebookId,
        // The article is rich text whatever the original was.
        type: 'richtext',
        language: note.language,
        publishedTemplate: theme,
        publishedMeta: draft.dek ? { dek: draft.dek } : undefined,
      },
      select: { id: true, title: true },
    })

    void (async () => {
      try {
        const { embeddingService } = await import('@/lib/ai/services/embedding.service')
        const { upsertNoteEmbedding } = await import('@/lib/embeddings')
        const { chunkIndexingService } = await import('@/lib/ai/services/chunk-indexing.service')
        const { embedding } = await embeddingService.generateNoteEmbedding(created.title, html)
        await upsertNoteEmbedding(created.id, embedding)
        await chunkIndexingService.indexNote(created.id, created.title, html)
      } catch {
        // Search indexing catches up later.
      }
    })()

    return NextResponse.json({
      noteId: created.id,
      title: created.title,
      notebookId: note.notebookId,
    })
  } catch (error: unknown) {
    if (error instanceof ContentLostError) {
      return NextResponse.json({ errorKey: 'ai.articleDraft.contentLost' }, { status: 422 })
    }
    const message = error instanceof Error ? error.message : 'Failed to write the article'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
