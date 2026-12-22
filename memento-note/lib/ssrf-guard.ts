import { lookup } from 'dns/promises'
import { isIP } from 'net'

/** Block hosts that must not be fetched by server-side proxies. */
function isBlockedFetchHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')

  if (!host || host === 'localhost' || host.endsWith('.localhost')) return true
  if (host === '0.0.0.0' || host === '::' || host === '::1') return true
  if (host.endsWith('.local') || host.endsWith('.internal')) return true

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (ipv4) {
    const octets = ipv4.slice(1, 5).map(Number)
    if (octets.some((n) => n > 255)) return true
    const [a, b] = octets
    if (a === 10 || a === 127 || a === 0) return true
    if (a === 169 && b === 254) return true
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    if (a === 100 && b >= 64 && b <= 127) return true
    if (a >= 224) return true
  }

  if (isIP(host) === 6) {
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(host)
    if (mapped) return isBlockedFetchHost(mapped[1])
    // IPv4-mapped in hex form, as normalized by URL: ::ffff:a00:1 → 10.0.0.1
    const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host)
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16)
      const lo = parseInt(mappedHex[2], 16)
      return isBlockedFetchHost(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`)
    }
    if (/^f[cd]/.test(host)) return true // fc00::/7 unique local
    if (/^fe[89ab]/.test(host)) return true // fe80::/10 link-local
    if (host.startsWith('ff')) return true // multicast
  }

  return false
}

export class BlockedUrlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BlockedUrlError'
  }
}

/**
 * Throws unless `raw` is an http(s) URL whose host resolves only to public addresses.
 * Use before any server-side fetch of a URL that a user or a model can influence.
 */
export async function assertPublicUrl(raw: string | URL): Promise<URL> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new BlockedUrlError('Invalid URL')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BlockedUrlError(`Protocol not allowed: ${url.protocol}`)
  }
  if (url.username || url.password) throw new BlockedUrlError('Credentials in URL are not allowed')

  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (isBlockedFetchHost(host)) throw new BlockedUrlError('Host not allowed')

  if (!isIP(host)) {
    let addresses: { address: string }[]
    try {
      addresses = await lookup(host, { all: true, verbatim: true })
    } catch {
      throw new BlockedUrlError('Host cannot be resolved')
    }
    if (addresses.length === 0 || addresses.some((a) => isBlockedFetchHost(a.address))) {
      throw new BlockedUrlError('Host resolves to a private address')
    }
  }
  return url
}

type SafeFetchOptions = {
  /** Default 10 s */
  timeoutMs?: number
  /** Default 3 */
  maxRedirects?: number
}

/**
 * `fetch` for untrusted URLs: public hosts only, every redirect re-checked, bounded time.
 * Residual risk: DNS rebinding between the check and the connection.
 */
export async function safeFetch(
  input: string | URL,
  init: RequestInit = {},
  { timeoutMs = 10_000, maxRedirects = 3 }: SafeFetchOptions = {},
): Promise<Response> {
  const signal = init.signal
    ? AbortSignal.any([init.signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs)

  let url = await assertPublicUrl(input)
  for (let hop = 0; ; hop++) {
    const res = await fetch(url, { ...init, redirect: 'manual', signal })
    const location = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && location) {
      if (hop >= maxRedirects) throw new BlockedUrlError('Too many redirects')
      url = await assertPublicUrl(new URL(location, url))
      continue
    }
    return res
  }
}
