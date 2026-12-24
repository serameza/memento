import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { appIdentityHeaders } from '@/lib/ai/app-headers'
import {
  API_KEY_CONFIG,
  BASE_URL_CONFIG,
  DEFAULT_BASE_URLS,
  type AIProvider,
} from '@/lib/ai/provider-settings'
import { getSystemConfig } from '@/lib/config'

async function requireAdmin() {
  const session = await auth()
  if (!session?.user?.id || (session.user as any).role !== 'ADMIN') return null
  return session
}

/**
 * The key typed on the page or, when the field is empty, the saved one. A saved key only goes to the
 * address it was saved for, so this route cannot be used to read it.
 */
async function resolveApiKey(provider: AIProvider, url: string, typed: unknown) {
  if (typeof typed === 'string' && typed) return typed
  const config = await getSystemConfig()
  const savedUrl = config[BASE_URL_CONFIG[provider]] || DEFAULT_BASE_URLS[provider]
  if (!savedUrl || withoutTrailingSlash(url) !== withoutTrailingSlash(savedUrl)) return undefined
  return config[API_KEY_CONFIG[provider]] || undefined
}

const withoutTrailingSlash = (url: string) => url.replace(/\/+$/, '')

/**
 * POST { provider, url, kind, apiKey? } → names of the models a provider offers.
 * The key travels in the body: addresses end up in the logs of reverse proxies.
 */
export async function POST(request: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => ({}))
  const { kind = 'tags', url } = body
  if (typeof body.provider !== 'string' || !Object.hasOwn(API_KEY_CONFIG, body.provider)) {
    return NextResponse.json({ success: false, models: [], error: 'Unknown provider' })
  }
  const provider = body.provider as AIProvider
  const rawUrl = typeof url === 'string' && url ? url : DEFAULT_BASE_URLS[provider]
  if (!rawUrl) {
    return NextResponse.json({ success: false, models: [], error: 'url is required' })
  }

  try {
    // Ollama: uses native /api/tags endpoint
    if (provider === 'ollama') {
      const baseUrl = rawUrl.replace(/\/$/, '').replace(/\/api$/, '')
      const res = await fetch(`${baseUrl}/api/tags`, {
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) {
        return NextResponse.json({ success: false, models: [], error: `Ollama ${res.status}` })
      }
      const data = await res.json()
      const models: string[] = (data.models ?? []).map((m: { name: string }) => m.name)
      return NextResponse.json({ success: true, models })
    }

    // All other providers: use OpenAI-compatible /v1/models endpoint
    const baseUrl = withoutTrailingSlash(rawUrl)
    const apiKey = await resolveApiKey(provider, rawUrl, body.apiKey)

    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`

    // For OpenRouter, add required headers
    if (provider === 'openrouter') {
      Object.assign(headers, appIdentityHeaders())
    }

    // Try provider-specific embeddings endpoint first for embeddings kind
    if (kind === 'embeddings') {
      try {
        const embRes = await fetch(`${baseUrl}/embeddings/models`, {
          headers,
          signal: AbortSignal.timeout(8000),
        })
        if (embRes.ok) {
          const embData = await embRes.json()
          const embModels: string[] = (embData.data ?? [])
            .map((m: { id: string }) => m.id)
            .filter(Boolean)
            .sort()
          if (embModels.length > 0) {
            return NextResponse.json({ success: true, models: embModels })
          }
        }
      } catch {
        // Fall through to /v1/models with keyword filter
      }
    }

    const res = await fetch(`${baseUrl}/models`, {
      headers,
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) {
      return NextResponse.json({ success: false, models: [], error: `Provider ${res.status}` })
    }

    const data = await res.json()
    let models: string[] = (data.data ?? [])
      .map((m: { id: string }) => m.id)
      .filter(Boolean)
      .sort()

    if (kind === 'embeddings') {
      const keywords = ['embed', 'embedding', 'ada', 'e5', 'bge', 'gte', 'minilm']
      const filtered = models.filter((id) => keywords.some((kw) => id.toLowerCase().includes(kw)))
      if (filtered.length > 0) models = filtered
    }

    return NextResponse.json({ success: true, models })
  } catch (err: any) {
    return NextResponse.json({ success: false, models: [], error: err.message ?? 'Request failed' })
  }
}
