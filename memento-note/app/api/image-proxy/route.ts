import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { BlockedUrlError, safeFetch } from '@/lib/ssrf-guard'

/** Bitmap formats only: an SVG served from this origin could run scripts with the visitor's session. */
const ALLOWED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
  'image/avif',
])
const MAX_BYTES = 10 * 1024 * 1024

/** Body as chunks, or null as soon as it goes over the limit. */
async function readLimited(res: Response): Promise<Uint8Array[] | null> {
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = res.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BYTES) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  return chunks
}

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const url = req.nextUrl.searchParams.get('url')
  if (!url) return NextResponse.json({ error: 'Missing url' }, { status: 400 })

  try {
    const res = await safeFetch(
      url,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; MementoBot/1.0)',
          Accept: 'image/*',
          Referer: new URL(url).origin,
        },
      },
      { timeoutMs: 5000 },
    )

    if (!res.ok) return NextResponse.json({ error: 'Fetch failed' }, { status: 502 })

    const contentType = (res.headers.get('content-type') || 'image/jpeg')
      .split(';')[0]
      .trim()
      .toLowerCase()
    if (!ALLOWED_TYPES.has(contentType)) {
      return NextResponse.json({ error: 'Not an image' }, { status: 400 })
    }

    const chunks = await readLimited(res)
    if (!chunks) return NextResponse.json({ error: 'Image too large' }, { status: 413 })

    return new NextResponse(new Blob(chunks as BlobPart[]), {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=604800',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (err) {
    if (err instanceof BlockedUrlError)
      return NextResponse.json({ error: 'Host not allowed' }, { status: 403 })
    return NextResponse.json({ error: 'Failed' }, { status: 502 })
  }
}
