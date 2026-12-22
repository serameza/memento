import { NextRequest, NextResponse } from 'next/server'
import { createNotification, getRecipientTranslator } from '@/lib/notifications'
import prisma from '@/lib/prisma'
import { rateLimitByIp } from '@/lib/rate-limit'

const REASONS = new Set([
  'illegal',
  'hate',
  'violence',
  'sexual',
  'harassment',
  'copyright',
  'spam',
  'other',
])

/**
 * POST { slug, reason, details? }      → report of a published note (/p/<slug>)
 * POST { siteSlug, reason, details? }  → report of a published notebook site (/c/<siteSlug>)
 */
export async function POST(request: NextRequest) {
  try {
    // Each report notifies the author and every administrator.
    const limit = await rateLimitByIp('content-report', 5, 600)
    if (!limit.allowed) return NextResponse.json({ error: 'rate_limited' }, { status: 429 })

    const body = await request.json().catch(() => null)
    const slug = typeof body?.slug === 'string' ? body.slug : ''
    const siteSlug = typeof body?.siteSlug === 'string' ? body.siteSlug : ''
    const reason = typeof body?.reason === 'string' ? body.reason : ''
    const details = typeof body?.details === 'string' ? body.details.slice(0, 2000) : ''
    if ((!slug && !siteSlug) || !reason) {
      return NextResponse.json({ error: 'slug and reason required' }, { status: 400 })
    }
    if (!REASONS.has(reason)) return NextResponse.json({ error: 'Invalid reason' }, { status: 400 })

    let ownerId: string | null
    let relatedId: string
    let publicPath: string
    if (siteSlug) {
      const site = await prisma.notebookSite.findUnique({
        where: { slug: siteSlug },
        select: {
          isPublic: true,
          notebook: { select: { id: true, userId: true, trashedAt: true } },
        },
      })
      if (!site || !site.isPublic || site.notebook.trashedAt)
        return NextResponse.json({ error: 'Site not found' }, { status: 404 })
      ownerId = site.notebook.userId
      relatedId = site.notebook.id
      publicPath = `/c/${siteSlug}`
    } else {
      const note = await prisma.note.findFirst({
        where: { publicSlug: slug, isPublic: true },
        select: { id: true, userId: true },
      })
      if (!note) return NextResponse.json({ error: 'Note not found' }, { status: 404 })
      ownerId = note.userId
      relatedId = note.id
      publicPath = `/p/${slug}`
    }

    // Notification to the owner
    if (ownerId) {
      const { t } = await getRecipientTranslator(ownerId)
      await createNotification({
        userId: ownerId,
        type: 'content_report',
        title: t('serverMessages.reportTitle', { reason }),
        message: details || t('serverMessages.reportOwnerMessage', { reason }),
        actionUrl: publicPath,
        relatedId,
      })
    }

    // Also notify admins
    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true },
    })
    for (const admin of admins) {
      const { t } = await getRecipientTranslator(admin.id)
      const message = t('serverMessages.reportAdminMessage', { path: publicPath, reason })
      await createNotification({
        userId: admin.id,
        type: 'content_report',
        title: t('serverMessages.reportTitle', { reason }),
        message: details ? `${message} — ${details}` : message,
        actionUrl: '/admin/published',
        relatedId,
      })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
