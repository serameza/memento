import type { NextRequest } from 'next/server'

/**
 * Public MCP endpoint (`/mcp`), forwarded to the MCP server container.
 *
 * The MCP server only listens on the Docker network; going through the web app means the
 * public /mcp works with the same reverse-proxy rule as the rest of the site (everything to
 * port 3000), instead of a separate rule to a second port. Authentication (x-api-key or
 * Authorization: Bearer mcp_sk_…) is checked by the MCP server itself.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UPSTREAM = `${(process.env.MCP_INTERNAL_URL || 'http://mcp-server:3001').replace(/\/+$/, '')}/mcp`

/** Request headers the MCP Streamable HTTP transport needs; nothing else (no cookies). */
const REQUEST_HEADERS = [
  'content-type',
  'accept',
  'x-api-key',
  'authorization',
  'mcp-session-id',
  'mcp-protocol-version',
  'last-event-id',
  'user-agent',
]
const RESPONSE_HEADERS = [
  'content-type',
  'mcp-session-id',
  'cache-control',
  'www-authenticate',
  'retry-after',
]
const MAX_BODY_BYTES = 4 * 1024 * 1024

async function forward(req: NextRequest): Promise<Response> {
  const headers = new Headers()
  for (const name of REQUEST_HEADERS) {
    const value = req.headers.get(name)
    if (value) headers.set(name, value)
  }
  const clientIp =
    req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (clientIp) headers.set('x-forwarded-for', clientIp)

  let body: ArrayBuffer | undefined
  if (req.method === 'POST') {
    body = await req.arrayBuffer()
    if (body.byteLength > MAX_BODY_BYTES) {
      return Response.json({ error: 'Request too large' }, { status: 413 })
    }
  }

  let upstream: Response
  try {
    upstream = await fetch(UPSTREAM, {
      method: req.method,
      headers,
      body,
      signal: req.signal,
      cache: 'no-store',
    })
  } catch {
    return Response.json(
      { error: 'The Memento MCP server is unavailable. Try again in a moment.' },
      { status: 503, headers: { 'retry-after': '30' } },
    )
  }

  const out = new Headers()
  for (const name of RESPONSE_HEADERS) {
    const value = upstream.headers.get(name)
    if (value) out.set(name, value)
  }
  if (upstream.headers.get('content-type')?.includes('text/event-stream')) {
    // Server-sent events: no buffering by proxies, no transformation.
    out.set('cache-control', 'no-cache, no-transform')
    out.set('x-accel-buffering', 'no')
  }
  return new Response(upstream.body, { status: upstream.status, headers: out })
}

export const GET = forward
export const POST = forward
export const DELETE = forward
