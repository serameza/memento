import { NextRequest, NextResponse } from 'next/server'
import { createNotification, getRecipientTranslator } from '@/lib/notifications'
import { revalidatePath } from 'next/cache'
import { Prisma } from '@prisma/client'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { moderateWithFallback } from '@/lib/publish/moderation-flow'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { isInteractivePageTemplate } from '@/lib/publish/types'
import { computePublishedSourceHash } from '@/lib/publish/template-render'
import { ARTICLE_THEMES, themeForTemplate, type ArticleTheme } from '@/lib/publish/article-types'
import {
  metaTexts,
  parsePublishedMeta,
  serializePublishedMeta,
  type PublishedMeta,
} from '@/lib/publish/published-meta'
import { slugErrorKey, validateSlug } from '@/lib/publish/slug'
import { extractNoteImages } from '@/lib/publish/note-images'
import { htmlToPlainText, leadText, makeExcerpt } from '@/lib/publish/article-text'
import { validateInteractivePage, type PageValidationResult } from '@/lib/interactive-page'
import { collectPageText } from '@/lib/interactive-page/page-text'
import { getSystemConfig } from '@/lib/config'
import { getSlidesProvider } from '@/lib/ai/factory'
import { generateInteractivePageFromContent } from '@/lib/ai/services/interactive-page-generate.service'
import { refuseInDemo } from '@/lib/demo/restrictions'

function moderationUnavailableResponse() {
  return NextResponse.json(
    { error: 'moderation_unavailable', errorKey: 'publish.moderationUnavailable' },
    { status: 503 },
  )
}

function generateSlug(title: string): string {
  const base =
    title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'note'
  return `${base}-${Math.random().toString(36).slice(2, 8)}`
}

async function ensureSlug(
  noteId: string,
  title: string,
  existingSlug: string | null,
): Promise<string> {
  let slug = existingSlug
  if (!slug) {
    slug = generateSlug(title || 'note')
    const existing = await prisma.note.findUnique({ where: { publicSlug: slug } })
    if (existing && existing.id !== noteId) slug = `${slug}-${Date.now().toString(36)}`
  }
  return slug
}

async function notifyFlaggedAdmins(noteId: string, title: string, reason: string) {
  const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } })
  for (const admin of admins) {
    const { t } = await getRecipientTranslator(admin.id)
    await createNotification({
      userId: admin.id,
      type: 'content_flagged',
      title: t('serverMessages.flaggedTitle'),
      message: t('serverMessages.flaggedMessage', { title, reason }),
      actionUrl: '/admin/published',
      relatedId: noteId,
    })
  }
}

type PublishUpdateData = {
  isPublic: boolean
  publicSlug: string | null
  publishedAt: Date | null
  publishedContent?: string | null
  publishedTemplate?: string | null
  publishedSourceHash?: string | null
  publishedMeta?: PublishedMeta | null
}

class SlugTakenError extends Error {}

async function updateNotePublishState(noteId: string, data: PublishUpdateData) {
  const { publishedMeta, ...rest } = data
  try {
    await prisma.note.update({
      where: { id: noteId },
      data: {
        ...rest,
        ...(publishedMeta === undefined
          ? {}
          : {
              publishedMeta:
                publishedMeta === null ? Prisma.DbNull : (publishedMeta as Prisma.InputJsonObject),
            }),
      },
    })
  } catch (err) {
    // two notes racing for the same address: the unique index decides
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')
      throw new SlugTakenError()
    throw err
  }
}

function slugTakenResponse() {
  return NextResponse.json({ error: 'slug_taken', errorKey: 'publish.slugTaken' }, { status: 409 })
}

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const refused = await refuseInDemo()
  if (refused) return refused

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const {
    noteId,
    action,
    mode,
    template,
    language,
    pageSpec,
    theme,
    slug: requestedSlug,
    meta: requestedMeta,
  } = body as {
    noteId?: string
    action?: string
    mode?: 'simple' | 'interactive-page'
    template?: string
    language?: string
    pageSpec?: unknown
    /** Mood of the article page. */
    theme?: string
    /** Chosen address (otherwise the existing one, or a generated one). */
    slug?: string
    /** Page settings: dek, SEO, cover, indexable. */
    meta?: unknown
  }

  if (!noteId) return NextResponse.json({ error: 'noteId required' }, { status: 400 })

  const note = await prisma.note.findFirst({
    where: { id: noteId, userId: session.user.id },
    select: {
      id: true,
      title: true,
      publicSlug: true,
      content: true,
      publishedTemplate: true,
      publishedMeta: true,
    },
  })
  if (!note) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (action === 'publish') {
    // ── Interactive page (PageSpecV1 JSON snapshot) ─────────────────────
    if (mode === 'interactive-page' || isInteractivePageTemplate(template)) {
      if (!(await hasUserAiConsent())) {
        return aiConsentForbiddenResponse()
      }

      let validatedPage: PageValidationResult | null = null
      if (pageSpec) {
        // Client-provided page (from the preview dialog): must validate as-is.
        // Never silently substitute a different page than the one previewed.
        const checked = validateInteractivePage(pageSpec)
        if (!checked.ok) {
          return NextResponse.json(
            { error: 'invalid_page_spec', issues: checked.issues.slice(0, 12) },
            { status: 422 },
          )
        }
        validatedPage = checked
      }

      if (!validatedPage) {
        // Deterministic generation, no model call
        const config = await getSystemConfig()
        const provider = getSlidesProvider(config)
        const generated = await generateInteractivePageFromContent({
          content: note.content || '',
          lang: language || 'en',
          title: note.title || undefined,
          provider,
        })
        if (!generated.ok) {
          return NextResponse.json(
            {
              error: generated.error || 'interactive_page_generation_failed',
              reason: generated.reason,
              issues: generated.issues?.slice(0, 12),
            },
            { status: 422 },
          )
        }
        validatedPage = { ok: true as const, page: generated.page }
      }

      // Moderate ALL human-facing text of the page (prose, callouts, demo
      // narration, tables, captions) — not just titles.
      const textForModeration = collectPageText(validatedPage.page).join('\n')

      const moderation = await moderateWithFallback(note.title || '', textForModeration)
      if (moderation.verdict === 'unavailable') return moderationUnavailableResponse()
      if (moderation.verdict === 'blocked') {
        return NextResponse.json(
          {
            error: 'blocked',
            reason: moderation.reason,
            categories: moderation.categories,
          },
          { status: 403 },
        )
      }
      if (moderation.verdict === 'flagged') {
        await notifyFlaggedAdmins(note.id, note.title || '', moderation.reason)
      }

      const slug = await ensureSlug(note.id, note.title || '', note.publicSlug)
      const sourceHash = computePublishedSourceHash(note.content || '')

      await updateNotePublishState(noteId, {
        isPublic: true,
        publicSlug: slug,
        publishedAt: new Date(),
        publishedContent: JSON.stringify(validatedPage.page),
        publishedTemplate: 'interactive-page',
        publishedSourceHash: sourceHash,
      })

      revalidatePath(`/p/${slug}`)
      return NextResponse.json({
        success: true,
        slug,
        mode: 'interactive-page',
        template: 'interactive-page',
        moderation: moderation.verdict === 'flagged' ? 'flagged' : undefined,
      })
    }

    // ── Article page: a moderated snapshot of the note, in a mood, with its settings ──
    if (mode !== undefined && mode !== 'simple') {
      return NextResponse.json({ error: 'Invalid mode' }, { status: 400 })
    }

    let articleTheme: ArticleTheme
    if (theme !== undefined) {
      if (!(ARTICLE_THEMES as readonly string[]).includes(theme)) {
        return NextResponse.json(
          { error: 'Invalid theme', errorKey: 'publish.themeInvalid' },
          { status: 400 },
        )
      }
      articleTheme = theme as ArticleTheme
    } else {
      articleTheme = isInteractivePageTemplate(note.publishedTemplate)
        ? 'note'
        : themeForTemplate(note.publishedTemplate)
    }

    const meta = parsePublishedMeta(
      requestedMeta === undefined ? note.publishedMeta : requestedMeta,
    )
    if (meta.cover && meta.cover !== 'auto' && meta.cover !== 'none') {
      const known = extractNoteImages(note.content).some((img) => img.src === meta.cover)
      if (!known) {
        // an explicit choice must be one of the note's pictures; a stored one that has since left the note falls back to automatic
        if (requestedMeta !== undefined) {
          return NextResponse.json(
            { error: 'Invalid cover', errorKey: 'publish.coverInvalid' },
            { status: 400 },
          )
        }
        meta.cover = 'auto'
      }
    }

    let slug: string
    if (requestedSlug !== undefined && requestedSlug !== null && requestedSlug !== '') {
      const checked = validateSlug(requestedSlug)
      if (!checked.ok) {
        return NextResponse.json(
          { error: 'Invalid slug', errorKey: slugErrorKey(checked.reason) },
          { status: 400 },
        )
      }
      const owner = await prisma.note.findUnique({
        where: { publicSlug: checked.slug },
        select: { id: true },
      })
      if (owner && owner.id !== note.id) return slugTakenResponse()
      slug = checked.slug
    } else {
      slug = await ensureSlug(note.id, note.title || '', note.publicSlug)
    }

    // Everything that becomes public is moderated: title, body and the texts of the settings.
    const moderatedText = [...metaTexts(meta), note.content || ''].join('\n\n')
    const moderation = await moderateWithFallback(note.title || '', moderatedText)
    if (moderation.verdict === 'unavailable') return moderationUnavailableResponse()
    if (moderation.verdict === 'blocked') {
      return NextResponse.json(
        {
          error: 'blocked',
          errorKey: 'publish.blocked',
          reason: moderation.reason,
          categories: moderation.categories,
        },
        { status: 403 },
      )
    }
    if (moderation.verdict === 'flagged') {
      await notifyFlaggedAdmins(note.id, note.title || '', moderation.reason)
    }

    const previousSlug = note.publicSlug
    const publishedAt = new Date()
    try {
      await updateNotePublishState(noteId, {
        isPublic: true,
        publicSlug: slug,
        publishedAt,
        publishedContent: note.content || '',
        publishedTemplate: articleTheme,
        publishedSourceHash: computePublishedSourceHash(note.content || ''),
        publishedMeta: serializePublishedMeta(meta),
      })
    } catch (err) {
      if (err instanceof SlugTakenError) return slugTakenResponse()
      throw err
    }

    revalidatePath(`/p/${slug}`)
    if (previousSlug && previousSlug !== slug) revalidatePath(`/p/${previousSlug}`)
    revalidatePath('/sitemap.xml')
    return NextResponse.json({
      success: true,
      slug,
      mode: 'simple',
      theme: articleTheme,
      meta,
      publishedAt: publishedAt.toISOString(),
      moderation: moderation.verdict === 'flagged' ? 'flagged' : undefined,
    })
  }

  if (action === 'unpublish') {
    // The slug is kept: publishing again later reuses the same address, so shared links come back.
    // The settings (standfirst, cover, SEO) and the mood stay too: publishing again puts the page back as it was.
    await updateNotePublishState(noteId, {
      isPublic: false,
      publicSlug: note.publicSlug,
      publishedAt: null,
      publishedContent: null,
      publishedTemplate: isInteractivePageTemplate(note.publishedTemplate)
        ? null
        : note.publishedTemplate,
      publishedSourceHash: null,
    })
    if (note.publicSlug) revalidatePath(`/p/${note.publicSlug}`)
    revalidatePath('/sitemap.xml')
    return NextResponse.json({ success: true })
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
}

/**
 * GET ?noteId=…                → the state the publish dialog needs.
 * GET ?noteId=…&checkSlug=foo  → { slug, available, reason? } for the address field (the note's own address counts as free).
 */
export async function GET(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const params = request.nextUrl.searchParams
  const noteId = params.get('noteId')
  if (!noteId) return NextResponse.json({ error: 'noteId required' }, { status: 400 })

  const note = await prisma.note.findFirst({
    where: { id: noteId, userId: session.user.id },
    select: {
      id: true,
      title: true,
      content: true,
      isPublic: true,
      publicSlug: true,
      publishedAt: true,
      publishedContent: true,
      publishedTemplate: true,
      publishedSourceHash: true,
      publishedMeta: true,
    },
  })
  if (!note) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const candidate = params.get('checkSlug')
  if (candidate !== null) {
    const checked = validateSlug(candidate)
    if (!checked.ok)
      return NextResponse.json({ slug: candidate, available: false, reason: checked.reason })
    const owner = await prisma.note.findUnique({
      where: { publicSlug: checked.slug },
      select: { id: true },
    })
    const taken = Boolean(owner && owner.id !== note.id)
    return NextResponse.json({
      slug: checked.slug,
      available: !taken,
      ...(taken ? { reason: 'taken' } : {}),
    })
  }

  const interactive = isInteractivePageTemplate(note.publishedTemplate)
  const isStale = Boolean(
    note.isPublic &&
    note.publishedSourceHash &&
    computePublishedSourceHash(note.content || '') !== note.publishedSourceHash,
  )
  return NextResponse.json({
    isPublic: note.isPublic,
    kind: note.isPublic ? (interactive ? 'interactive' : 'article') : null,
    slug: note.publicSlug,
    defaultSlug: note.publicSlug ?? (await ensureSlug(note.id, note.title || '', null)),
    theme: interactive ? 'note' : themeForTemplate(note.publishedTemplate),
    meta: parsePublishedMeta(note.publishedMeta),
    isStale,
    // an older page that still shows the live note instead of a snapshot
    isLive: Boolean(note.isPublic && !interactive && !note.publishedContent),
    publishedAt: note.publishedAt?.toISOString() ?? null,
    images: extractNoteImages(note.content),
    // what the search-engine fields fall back to when left empty
    title: note.title ?? '',
    excerpt: makeExcerpt(leadText(note.content || '') || htmlToPlainText(note.content || ''), 155),
  })
}
