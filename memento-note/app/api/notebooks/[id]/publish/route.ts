import { NextRequest, NextResponse } from 'next/server'
import { createNotification, getRecipientTranslator } from '@/lib/notifications'
import { revalidatePath } from 'next/cache'
import { Prisma } from '@prisma/client'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { ARTICLE_THEMES, type ArticleTheme } from '@/lib/publish/article-types'
import { htmlToPlainText, makeExcerpt } from '@/lib/publish/article-text'
import { slugErrorKey, validateSlug } from '@/lib/publish/slug'
import { buildSiteModerationBatches, moderateSite } from '@/lib/publish/moderation-flow'
import {
  SiteSnapshotError,
  buildSiteSnapshot,
  changedSnapshotNoteIds,
  deriveSiteSlug,
} from '@/lib/publish/site-snapshot'
import {
  SITE_MAX_NOTES,
  cleanSiteDescription,
  parseSiteSnapshot,
  siteThemeForTemplate,
  type SiteSnapshot,
} from '@/lib/publish/site-types'
import { refuseInDemo } from '@/lib/demo/restrictions'

type RouteContext = { params: Promise<{ id: string }> }

/** The notes a site can be made of: the notebook's own notes that are neither in the trash nor archived. */
function candidateWhere(notebookId: string, userId: string) {
  return { notebookId, userId, trashedAt: null, isArchived: false }
}

function revalidateSite(slug: string, snapshotNotes: Array<{ slug: string }>) {
  revalidatePath(`/c/${slug}`)
  for (const note of snapshotNotes) revalidatePath(`/c/${slug}/${note.slug}`)
}

function slugTakenResponse() {
  return NextResponse.json({ error: 'slug_taken', errorKey: 'publish.slugTaken' }, { status: 409 })
}

/** The address is used by another notebook's site, or by a published note (/p keeps its own namespace, but one word must not mean two things). */
async function isSlugTaken(slug: string, notebookId: string): Promise<boolean> {
  const [site, note] = await Promise.all([
    prisma.notebookSite.findUnique({ where: { slug }, select: { notebookId: true } }),
    prisma.note.findUnique({ where: { publicSlug: slug }, select: { id: true } }),
  ])
  return Boolean((site && site.notebookId !== notebookId) || note)
}

/** A free address for a new site: the notebook's name, with a short suffix when that is taken. */
async function suggestSlug(name: string, notebookId: string): Promise<string> {
  const base = deriveSiteSlug(name)
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate =
      attempt === 0 ? base : `${base.slice(0, 70)}-${Math.random().toString(36).slice(2, 6)}`
    if (validateSlug(candidate).ok && !(await isSlugTaken(candidate, notebookId))) return candidate
  }
  return `${base.slice(0, 60)}-${Date.now().toString(36)}`
}

async function ownedNotebook(notebookId: string, userId: string) {
  return prisma.notebook.findFirst({
    where: { id: notebookId, userId },
    select: { id: true, name: true, trashedAt: true, site: true },
  })
}

/**
 * GET                → the state the publish dialog needs: the site (or null), every note that could be published
 *                      in the order they would appear, and whether the published notes changed since.
 * GET ?checkSlug=foo → { slug, available, reason? } for the address field (the site's own address counts as free).
 */
export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { id: notebookId } = await params
    const notebook = await ownedNotebook(notebookId, session.user.id)
    if (!notebook) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const candidate = request.nextUrl.searchParams.get('checkSlug')
    if (candidate !== null) {
      const checked = validateSlug(candidate)
      if (!checked.ok)
        return NextResponse.json({ slug: candidate, available: false, reason: checked.reason })
      const taken = await isSlugTaken(checked.slug, notebookId)
      return NextResponse.json({
        slug: checked.slug,
        available: !taken,
        ...(taken ? { reason: 'taken' } : {}),
      })
    }

    const live = await prisma.note.findMany({
      where: candidateWhere(notebookId, session.user.id),
      select: { id: true, title: true, content: true },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    })

    const site = notebook.site
    const snapshot = site ? parseSiteSnapshot(site.snapshot) : null
    let selectedIds: string[] = []
    if (snapshot) selectedIds = snapshot.notes.map((n) => n.noteId)
    else if (site) {
      try {
        const parsed = JSON.parse(site.selectedNoteIds)
        if (Array.isArray(parsed))
          selectedIds = parsed.filter((id): id is string => typeof id === 'string')
      } catch {
        selectedIds = []
      }
    }

    const changed = new Set(snapshot ? changedSnapshotNoteIds(snapshot, live) : [])
    const byId = new Map(live.map((n) => [n.id, n]))
    const selectedLive = selectedIds
      .map((id) => byId.get(id))
      .filter((n): n is NonNullable<typeof n> => Boolean(n))
    const selectedSet = new Set(selectedLive.map((n) => n.id))
    // first publication: everything selected, in the notebook's order
    const ordered = site ? [...selectedLive, ...live.filter((n) => !selectedSet.has(n.id))] : live

    const notes = ordered.map((n) => ({
      id: n.id,
      title: n.title ?? '',
      excerpt: makeExcerpt(htmlToPlainText(n.content || '').slice(0, 600), 90),
      selected: site ? selectedSet.has(n.id) : true,
      changed: changed.has(n.id),
    }))

    return NextResponse.json({
      notebook: { id: notebook.id, name: notebook.name },
      site: site
        ? {
            slug: site.slug,
            isPublic: site.isPublic,
            publishedAt: site.publishedAt.toISOString(),
            theme: snapshot ? snapshot.theme : siteThemeForTemplate(site.template),
            description: snapshot ? snapshot.description : cleanSiteDescription(site.description),
            indexable: snapshot ? snapshot.indexable : false,
            // a site published before snapshots shows the live notes: it is « up to date » only once republished
            isLegacy: !snapshot,
            isStale: Boolean(snapshot && site.isPublic && changed.size > 0),
            changedNoteIds: Array.from(changed),
          }
        : null,
      notes,
      defaultSlug: site?.slug ?? (await suggestSlug(notebook.name, notebookId)),
    })
  } catch (error: unknown) {
    console.error('[notebooks/publish] GET error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load' },
      { status: 500 },
    )
  }
}

/**
 * POST { selectedNoteIds (ordered), theme, description, slug?, indexable } → publishes (or updates) the site:
 * the selected notes are frozen into the snapshot, after a moderation pass that refuses publication when it can not run.
 */
export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const refused = await refuseInDemo()
    if (refused) return refused
    const userId = session.user.id
    const { id: notebookId } = await params

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object')
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    const {
      selectedNoteIds,
      theme,
      description,
      slug: requestedSlug,
      indexable,
    } = body as {
      selectedNoteIds?: unknown
      theme?: unknown
      description?: unknown
      slug?: unknown
      indexable?: unknown
    }

    if (!Array.isArray(selectedNoteIds) || selectedNoteIds.length === 0) {
      return NextResponse.json(
        { error: 'selectedNoteIds is required', errorKey: 'notebookSite.selectAtLeastOne' },
        { status: 400 },
      )
    }
    if (selectedNoteIds.length > SITE_MAX_NOTES) {
      return NextResponse.json(
        { error: 'too_many_notes', errorKey: 'notebookSite.tooManyNotes' },
        { status: 400 },
      )
    }

    const notebook = await ownedNotebook(notebookId, userId)
    if (!notebook || notebook.trashedAt)
      return NextResponse.json({ error: 'Notebook not found' }, { status: 404 })
    const previous: SiteSnapshot | null = notebook.site
      ? parseSiteSnapshot(notebook.site.snapshot)
      : null

    let siteTheme: ArticleTheme
    if (theme === undefined)
      siteTheme =
        previous?.theme ??
        (notebook.site ? siteThemeForTemplate(notebook.site.template) : 'magazine')
    else if (typeof theme === 'string' && (ARTICLE_THEMES as readonly string[]).includes(theme))
      siteTheme = theme as ArticleTheme
    else
      return NextResponse.json(
        { error: 'Invalid theme', errorKey: 'publish.themeInvalid' },
        { status: 400 },
      )

    if (description !== undefined && typeof description !== 'string') {
      return NextResponse.json({ error: 'Invalid description' }, { status: 400 })
    }
    const siteDescription = cleanSiteDescription(
      description ?? previous?.description ?? notebook.site?.description ?? '',
    )
    const siteIndexable =
      typeof indexable === 'boolean' ? indexable : (previous?.indexable ?? false)

    // Only notes of this notebook, owned by this user, can be published on its site.
    const notes = await prisma.note.findMany({
      where: candidateWhere(notebookId, userId),
      select: { id: true, title: true, content: true },
    })

    let snapshot: SiteSnapshot
    try {
      snapshot = buildSiteSnapshot({
        notes,
        selectedNoteIds: selectedNoteIds.filter((id): id is string => typeof id === 'string'),
        theme: siteTheme,
        description: siteDescription,
        indexable: siteIndexable,
        previous,
      })
    } catch (err) {
      if (err instanceof SiteSnapshotError) {
        if (err.code === 'foreign')
          return NextResponse.json(
            { error: 'foreign_notes', errorKey: 'notebookSite.notesInvalid' },
            { status: 400 },
          )
        if (err.code === 'tooMany')
          return NextResponse.json(
            { error: 'too_many_notes', errorKey: 'notebookSite.tooManyNotes' },
            { status: 400 },
          )
        return NextResponse.json(
          { error: 'selectedNoteIds is required', errorKey: 'notebookSite.selectAtLeastOne' },
          { status: 400 },
        )
      }
      throw err
    }

    let slug: string
    if (requestedSlug !== undefined && requestedSlug !== null && requestedSlug !== '') {
      const checked = validateSlug(requestedSlug)
      if (!checked.ok)
        return NextResponse.json(
          { error: 'Invalid slug', errorKey: slugErrorKey(checked.reason) },
          { status: 400 },
        )
      if (await isSlugTaken(checked.slug, notebookId)) return slugTakenResponse()
      slug = checked.slug
    } else {
      slug = notebook.site?.slug ?? (await suggestSlug(notebook.name, notebookId))
    }

    // Same check as a single published note, over everything that becomes public: name, description, titles, texts.
    const moderation = await moderateSite(
      buildSiteModerationBatches(notebook.name, snapshot.description, snapshot.notes),
    )
    if (moderation.verdict === 'unavailable') {
      return NextResponse.json(
        { error: 'moderation_unavailable', errorKey: 'publish.moderationUnavailable' },
        { status: 503 },
      )
    }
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
      const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } })
      for (const admin of admins) {
        const { t } = await getRecipientTranslator(admin.id)
        await createNotification({
          userId: admin.id,
          type: 'content_flagged',
          title: t('serverMessages.flaggedTitle'),
          message: t('serverMessages.flaggedMessage', {
            title: notebook.name,
            reason: String(moderation.reason),
          }),
          actionUrl: '/admin/published',
          relatedId: notebook.id,
        })
      }
    }

    const data = {
      isPublic: true,
      slug,
      template: siteTheme,
      selectedNoteIds: JSON.stringify(snapshot.notes.map((n) => n.noteId)),
      description: snapshot.description || null,
      snapshot: snapshot as unknown as Prisma.InputJsonObject,
      publishedAt: new Date(),
    }
    let site
    try {
      site = await prisma.notebookSite.upsert({
        where: { notebookId },
        create: { notebookId, ...data },
        update: data,
      })
    } catch (err) {
      // two sites racing for the same address: the unique index decides
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')
        return slugTakenResponse()
      throw err
    }

    // the new pages, and the old ones (an address that changed, a note that left the site)
    revalidateSite(site.slug, snapshot.notes)
    if (notebook.site && (notebook.site.slug !== site.slug || previous)) {
      revalidateSite(notebook.site.slug, previous?.notes ?? [])
    }
    revalidatePath('/sitemap.xml')

    return NextResponse.json({
      success: true,
      slug: site.slug,
      url: `/c/${site.slug}`,
      noteCount: snapshot.notes.length,
      theme: siteTheme,
      publishedAt: site.publishedAt.toISOString(),
      moderation: moderation.verdict === 'flagged' ? 'flagged' : undefined,
    })
  } catch (error: unknown) {
    console.error('[notebooks/publish] POST error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to publish' },
      { status: 500 },
    )
  }
}

/**
 * DELETE → takes the site offline. The address, the settings and the snapshot are kept: publishing again
 * puts the same site back at the same address.
 */
export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { id: notebookId } = await params

    const notebook = await ownedNotebook(notebookId, session.user.id)
    if (!notebook) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    if (notebook.site) {
      await prisma.notebookSite.update({ where: { notebookId }, data: { isPublic: false } })
      revalidateSite(notebook.site.slug, parseSiteSnapshot(notebook.site.snapshot)?.notes ?? [])
      revalidatePath('/sitemap.xml')
    }
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to unpublish' },
      { status: 500 },
    )
  }
}
