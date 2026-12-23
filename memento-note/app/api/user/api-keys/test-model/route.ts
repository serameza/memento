import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { isByokProviderAllowed } from '@/lib/byok'
import { VALID_PROVIDERS, type AiGatewayProvider } from '@/lib/ai/router'
import { safeFetch } from '@/lib/ssrf-guard'
import { getServerTranslator } from '@/lib/i18n/server-translator'
import { appIdentityHeaders } from '@/lib/ai/app-headers'
import { refuseInDemo } from '@/lib/demo/restrictions'

function cleanReply(text: string): string {
  // Strip <think>...</think> reasoning blocks (DeepSeek, MiniMax, etc.)
  return (
    text
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '')
      .trim() || text.trim()
  )
}

const PROVIDER_URLS: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  deepseek: 'https://api.deepseek.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  mistral: 'https://api.mistral.ai/v1',
  zai: 'https://api.zukijourney.com/v1',
  minimax: 'https://api.minimax.io/v1',
  glm: 'https://open.bigmodel.ai/api/paas/v4',
}

/**
 * POST /api/user/api-keys/test-model { provider, key, model, baseUrl? } — the key stays out of the URL, hence of the logs.
 * Sends a minimal chat completion to verify the key + model work end-to-end.
 */
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const refused = await refuseInDemo()
  if (refused) return refused

  const payload = await request.json().catch(() => null)
  const provider = payload?.provider as AiGatewayProvider
  const apiKey = typeof payload?.key === 'string' ? payload.key : ''
  const model = typeof payload?.model === 'string' ? payload.model : ''
  const baseUrl =
    typeof payload?.baseUrl === 'string' && payload.baseUrl ? payload.baseUrl : undefined

  if (!provider || apiKey.length < 4 || !model) {
    return NextResponse.json({ error: 'Missing parameters' }, { status: 400 })
  }

  if (!VALID_PROVIDERS.has(provider)) {
    return NextResponse.json({ error: 'Invalid provider' }, { status: 400 })
  }

  if (!isByokProviderAllowed(provider)) {
    return NextResponse.json({ error: 'Unsupported provider' }, { status: 400 })
  }

  const t = await getServerTranslator()
  const modelNotFound = () => t('serverMessages.modelNotFound').replace('{model}', () => model)
  const httpError = (status: number) =>
    t('serverMessages.providerHttpError').replace('{status}', String(status))

  const start = Date.now()

  try {
    // Anthropic has a different API format
    if (
      provider === 'anthropic' ||
      provider === 'anthropic_custom' ||
      provider === 'custom_anthropic'
    ) {
      const url = baseUrl
        ? `${baseUrl.replace(/\/$/, '')}/messages`
        : 'https://api.anthropic.com/v1/messages'

      const res = await safeFetch(url, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model,
          max_tokens: 60,
          messages: [{ role: 'user', content: 'Say: ok' }],
        }),
        signal: AbortSignal.timeout(20_000),
      })

      const latency = Date.now() - start
      if (res.status === 401 || res.status === 403) {
        return NextResponse.json({ ok: false, error: t('byok.keyInvalid') })
      }
      if (res.status === 404) {
        return NextResponse.json({ ok: false, error: modelNotFound() })
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return NextResponse.json({
          ok: false,
          error: body?.error?.message ?? httpError(res.status),
        })
      }
      const body = await res.json()
      const raw = body?.content?.[0]?.text ?? 'ok'
      return NextResponse.json({ ok: true, latency, reply: cleanReply(raw) })
    }

    // Google AI
    if (provider === 'google') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`
      const res = await safeFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Reply with: ok' }] }],
          generationConfig: { maxOutputTokens: 5 },
        }),
        signal: AbortSignal.timeout(20_000),
      })
      const latency = Date.now() - start
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        if (res.status === 400 && body?.error?.message?.includes('not found')) {
          return NextResponse.json({ ok: false, error: modelNotFound() })
        }
        return NextResponse.json({
          ok: false,
          error: body?.error?.message ?? httpError(res.status),
        })
      }
      const body = await res.json()
      const raw = body?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'ok'
      return NextResponse.json({ ok: true, latency, reply: cleanReply(raw) })
    }

    // OpenAI-compatible (openai, deepseek, minimax, openrouter, mistral, glm, zai, custom_openai, custom, lmstudio)
    const url =
      provider === 'custom' || provider === 'custom_openai'
        ? `${(baseUrl ?? '').replace(/\/$/, '')}/chat/completions`
        : `${PROVIDER_URLS[provider] ?? ''}/chat/completions`

    if (!url || url.startsWith('/')) {
      return NextResponse.json({ ok: false, error: t('serverMessages.apiUrlMissing') })
    }

    const headers: Record<string, string> = {
      'content-type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }
    if (provider === 'openrouter') {
      Object.assign(headers, appIdentityHeaders())
    }

    const res = await safeFetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        max_tokens: 5,
        messages: [{ role: 'user', content: 'Reply with: ok' }],
      }),
      signal: AbortSignal.timeout(20_000),
    })

    const latency = Date.now() - start

    if (res.status === 401 || res.status === 403) {
      return NextResponse.json({ ok: false, error: t('byok.keyInvalid') })
    }
    if (res.status === 404) {
      return NextResponse.json({ ok: false, error: modelNotFound() })
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      const msg = body?.error?.message ?? body?.message ?? httpError(res.status)
      return NextResponse.json({ ok: false, error: msg })
    }

    const body = await res.json()
    const raw = body?.choices?.[0]?.message?.content ?? 'ok'
    return NextResponse.json({ ok: true, latency, reply: cleanReply(raw) })
  } catch (err: unknown) {
    const latency = Date.now() - start
    if (err instanceof Error && err.name === 'TimeoutError') {
      return NextResponse.json({ ok: false, error: t('serverMessages.requestTimeout') })
    }
    return NextResponse.json({
      ok: false,
      error: err instanceof Error ? err.message : t('general.error'),
      latency,
    })
  }
}
