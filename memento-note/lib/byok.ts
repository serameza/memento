import { prisma } from '@/lib/prisma'
import { decryptApiKey, encryptApiKey, hashApiKey } from '@/lib/crypto'
import { VALID_PROVIDERS, type AiGatewayProvider } from '@/lib/ai/router'
import { getProviderConfigKeys } from '@/lib/ai/factory'

/** Thrown when user has active BYOK configured but it can't be loaded (decryption failure, etc.). */
export class ByokUnavailableError extends Error {
  readonly code = 'BYOK_UNAVAILABLE'
  constructor(msg = 'Your API key is configured but could not be loaded.') {
    super(msg)
    this.name = 'ByokUnavailableError'
  }
}

/** Local model servers belong to the administrator: a personal key only makes sense for a remote service. */
export const BYOK_PROVIDERS: readonly AiGatewayProvider[] = [...VALID_PROVIDERS].filter(
  (p) => p !== 'ollama' && p !== 'lmstudio',
) as AiGatewayProvider[]

export function isByokProviderAllowed(provider: string): boolean {
  return BYOK_PROVIDERS.includes(provider as AiGatewayProvider)
}

export async function hasAnyActiveByok(userId: string): Promise<boolean> {
  const count = await prisma.userAPIKey.count({
    where: { userId, isActive: true },
  })
  return count > 0
}

export async function getActiveByokKey(userId: string, provider: string) {
  if (!isByokProviderAllowed(provider)) return null
  return prisma.userAPIKey.findFirst({
    where: { userId, provider, isActive: true },
  })
}

async function resolveByokApiKey(
  userId: string,
  providerType: string,
  feature?: string,
): Promise<{
  plaintext: string
  provider: string
  model: string | null
  baseUrl: string | null
} | null> {
  const row = await getActiveByokKey(userId, providerType)
  if (!row) return null
  try {
    const plaintext = await decryptApiKey(row.encryptedKey)
    prisma.userAPIKey
      .update({
        where: { id: row.id },
        data: { lastUsedAt: new Date(), lastUsedFor: feature || null },
      })
      .catch((err) => {
        console.error('[byok] Failed to update lastUsedAt/lastUsedFor:', err)
      })
    return { plaintext, provider: row.provider, model: row.model, baseUrl: row.baseUrl ?? null }
  } catch (err) {
    console.error('[byok] Failed to decrypt key for provider', providerType, err)
    return null
  }
}

/**
 * Returns any active BYOK key for the user.
 * Prefers a key matching preferredProvider, falls back to any active key.
 * This allows BYOK to work regardless of which provider the admin configured.
 */
export async function getAnyActiveByokForUser(
  userId: string,
  preferredProvider?: string,
  feature?: string,
): Promise<{
  plaintext: string
  provider: string
  model: string | null
  baseUrl: string | null
} | null> {
  // 1. Try exact match first
  if (preferredProvider) {
    const exact = await resolveByokApiKey(userId, preferredProvider, feature)
    if (exact) return exact
  }

  // 2. Fall back to any active key
  const anyRow = await prisma.userAPIKey.findFirst({
    where: { userId, isActive: true },
    orderBy: { lastUsedAt: 'desc' },
  })
  if (!anyRow) return null

  try {
    const plaintext = await decryptApiKey(anyRow.encryptedKey)
    prisma.userAPIKey
      .update({
        where: { id: anyRow.id },
        data: { lastUsedAt: new Date(), lastUsedFor: feature || null },
      })
      .catch((err) => {
        console.error('[byok] Failed to update lastUsedAt/lastUsedFor:', err)
      })
    return {
      plaintext,
      provider: anyRow.provider,
      model: anyRow.model,
      baseUrl: anyRow.baseUrl ?? null,
    }
  } catch (err) {
    console.error('[byok] Failed to decrypt any active key:', err)
    return null
  }
}

export async function applyByokToConfig(
  userId: string,
  providerType: string,
  config: Record<string, string>,
  feature?: string,
): Promise<{ config: Record<string, string>; usedByok: boolean; model: string | null }> {
  const byok = await resolveByokApiKey(userId, providerType, feature)
  if (!byok) return { config, usedByok: false, model: null }

  const { apiKeyConfigKey } = getProviderConfigKeys(providerType)
  if (!apiKeyConfigKey) return { config, usedByok: false, model: null }

  return {
    config: { ...config, [apiKeyConfigKey]: byok.plaintext },
    usedByok: true,
    model: byok.model,
  }
}

export async function upsertUserApiKey(params: {
  userId: string
  provider: AiGatewayProvider
  plaintext: string
  alias?: string
  model?: string
  baseUrl?: string
}) {
  const encryptedKey = await encryptApiKey(params.plaintext)
  const keyHash = hashApiKey(params.plaintext)

  return prisma.userAPIKey.upsert({
    where: {
      userId_provider: {
        userId: params.userId,
        provider: params.provider,
      },
    },
    create: {
      userId: params.userId,
      provider: params.provider,
      alias: params.alias ?? '',
      encryptedKey,
      keyHash,
      model: params.model ?? null,
      baseUrl: params.baseUrl ?? null,
      isActive: true,
    },
    update: {
      alias: params.alias ?? '',
      encryptedKey,
      keyHash,
      model: params.model ?? null,
      baseUrl: params.baseUrl ?? null,
      isActive: true,
    },
  })
}

export function toPublicApiKey(row: {
  provider: string
  alias: string
  model: string | null
  baseUrl: string | null
  isActive: boolean
  lastUsedAt: Date | null
  createdAt: Date
  updatedAt: Date
}) {
  return {
    provider: row.provider,
    alias: row.alias,
    model: row.model,
    baseUrl: row.baseUrl,
    isActive: row.isActive,
    lastUsedAt: row.lastUsedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}
