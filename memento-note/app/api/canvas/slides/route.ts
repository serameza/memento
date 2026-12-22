import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { deckFileName, inlineDeckImages, loadUserDeck } from '@/lib/slides/stored'
import { renderDeckHtml } from '@/lib/slides/render-html'
import { siteOrigin } from '@/lib/seo/site'
import { deckCanvasData } from '@/lib/slides/generate'
import { resolveSlideTheme } from '@/lib/slides/themes'

/**
 * GET ?id=…            the presentation as a standalone HTML page (opened in a new tab)
 * GET ?id=…&download=1 the same page as a file
 * The note's images are embedded so the page works offline and outside the app.
 */
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const canvasId = req.nextUrl.searchParams.get('id')
  if (!canvasId) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }
  const stored = await loadUserDeck(canvasId, session.user.id)
  if (!stored) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const download = req.nextUrl.searchParams.get('download') === '1'
  // Images are embedded in both cases: the sandboxed page cannot send the session cookie.
  const deck = await inlineDeckImages(stored.deck, session.user.id)
  return new Response(renderDeckHtml(deck, { assetOrigin: download ? siteOrigin() : undefined }), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      // The page runs its own navigation script; the sandbox gives it an opaque origin,
      // so it cannot read cookies or call the app's API.
      'Content-Security-Policy': 'sandbox allow-scripts allow-popups allow-modals',
      'X-Content-Type-Options': 'nosniff',
      ...(download
        ? {
            'Content-Disposition': `attachment; filename="${deckFileName(deck.title || stored.name, 'html')}"`,
          }
        : {}),
    },
  })
}

/** PATCH { id, theme } — re-render a saved deck in another theme (no AI call, free). */
export async function PATCH(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { id, theme } = (await req.json().catch(() => ({}))) as { id?: string; theme?: string }
  const themeId = resolveSlideTheme(theme)
  if (!id || !themeId) {
    return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 })
  }
  const stored = await loadUserDeck(id, session.user.id)
  if (!stored) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const deck = { ...stored.deck, theme: themeId }
  const { html: _html, spec: _spec, ...rest } = stored.data
  const data = deckCanvasData(deck, { ...rest, theme: themeId })
  await prisma.canvas.updateMany({ where: { id, userId: session.user.id }, data: { data } })
  return NextResponse.json({
    success: true,
    theme: themeId,
    html: JSON.parse(data).html,
    spec: deck,
  })
}
