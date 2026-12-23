import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { isByokProviderAllowed } from '@/lib/byok'
import { fetchLiveModelsForProvider, type FetchModelsResult } from '@/lib/ai/models-list'
import { VALID_PROVIDERS, type AiGatewayProvider } from '@/lib/ai/router'
import { safeFetch } from '@/lib/ssrf-guard'
import { refuseInDemo } from '@/lib/demo/restrictions'

/**
 * POST /api/user/api-keys/verify { provider, key, baseUrl? } — the key stays out of the URL, hence of the logs.
 *
 * Verifies that the user's API key is valid by attempting to fetch models.
 * Returns validity status and available models if successful.
 *
 * Key is only considered VALID if we can fetch models from the actual provider API.
 * Fallback to hardcoded suggestions is NOT considered valid verification.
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
  const apiKey = typeof body?.key === 'string' ? body.key : ''
  const baseUrl = typeof body?.baseUrl === 'string' && body.baseUrl ? body.baseUrl : undefined

  if (!provider || !apiKey) {
    return NextResponse.json({ error: 'Missing parameters' }, { status: 400 })
  }

  if (!VALID_PROVIDERS.has(provider)) {
    return NextResponse.json({ error: 'Invalid provider' }, { status: 400 })
  }

  if (!isByokProviderAllowed(provider)) {
    return NextResponse.json({ error: 'Unsupported provider' }, { status: 400 })
  }

  try {
    const result: FetchModelsResult = await fetchLiveModelsForProvider(
      provider,
      apiKey,
      baseUrl,
      safeFetch,
    )

    // Only consider key valid if we got models from the REAL API (not fallbacks)
    // Exception: Anthropic/Google/custom don't guarantee public /models endpoints, so we accept fallbacks for them
    const acceptsFallbacks =
      provider === 'anthropic' ||
      provider === 'anthropic_custom' ||
      provider === 'custom_anthropic' ||
      provider === 'google' ||
      provider === 'minimax' ||
      provider === 'custom' ||
      provider === 'custom_openai'
    const isValid = result.models.length > 0 && (result.fromApi || acceptsFallbacks)

    return NextResponse.json({
      valid: isValid,
      models: result.models,
      fromApi: result.fromApi,
      message: isValid
        ? result.fromApi
          ? `${result.models.length} model(s) found through the ${provider} API`
          : `${result.models.length} model(s) suggested for ${provider}`
        : 'No model found - check your API key',
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid API key'
    console.error(`[verify] ${provider} failed:`, error)
    return NextResponse.json(
      {
        valid: false,
        models: [],
        fromApi: false,
        message,
      },
      { status: 200 },
    ) // Return 200 with valid:false for UI handling
  }
}
