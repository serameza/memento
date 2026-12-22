import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { loadUserDeck, deckFileName } from '@/lib/slides/stored'
import { renderDeckPptx } from '@/lib/slides/render-pptx'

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
  try {
    const buffer = await renderDeckPptx(stored.deck, { userId: session.user.id })
    const filename = deckFileName(stored.deck.title || stored.name, 'pptx')
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(buffer.length),
      },
    })
  } catch (err) {
    console.error('[PPTX Export]', err)
    return NextResponse.json({ error: 'Export failed' }, { status: 500 })
  }
}
