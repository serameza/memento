import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getActiveByokKey, isByokProviderAllowed } from '@/lib/byok'
import { decryptApiKey } from '@/lib/crypto'
import { fetchLiveModelsForProvider, type FetchModelsResult } from '@/lib/ai/models-list'
import { VALID_PROVIDERS, type AiGatewayProvider } from '@/lib/ai/router'
import { safeFetch } from '@/lib/ssrf-guard'
import { refuseInDemo } from '@/lib/demo/restrictions'

/**
 * POST /api/user/api-keys/live-models { provider, key?, baseUrl? } — the key stays out of the URL, hence of the logs.
 *
 * Lists the provider's models. Without a key (typed or saved) the list is empty:
 * there is no hard-coded fallback.
 */
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const refused = await refuseInDemo()
  if (refused) return refused

  const body = await request.json().catch(() => null)
  const provider = body?.provider as AiGatewayProvider
  let apiKey = typeof body?.key === 'string' ? body.key : ''
  let baseUrl = typeof body?.baseUrl === 'string' && body.baseUrl ? body.baseUrl : undefined

  if (!provider) {
    return NextResponse.json({ error: 'Missing provider' }, { status: 400 })
  }

  if (!VALID_PROVIDERS.has(provider)) {
    return NextResponse.json({ error: 'Invalid provider' }, { status: 400 })
  }

  if (!isByokProviderAllowed(provider)) {
    return NextResponse.json({ error: 'Unsupported provider' }, { status: 400 })
  }

  if (!apiKey || apiKey.length < 4) {
    const saved = await getActiveByokKey(session.user.id, provider)
    if (saved) {
      try {
        apiKey = await decryptApiKey(saved.encryptedKey)
        if (!baseUrl && saved.baseUrl) baseUrl = saved.baseUrl
      } catch {
        apiKey = ''
      }
    }
  }

  if (!apiKey || apiKey.length < 4) {
    return NextResponse.json({ success: true, models: [], fromApi: false })
  }

  const result: FetchModelsResult = await fetchLiveModelsForProvider(
    provider,
    apiKey,
    baseUrl,
    safeFetch,
  )
  return NextResponse.json({ success: true, models: result.models, fromApi: result.fromApi })
}
