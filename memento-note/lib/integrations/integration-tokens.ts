import { openSecret, sealSecret } from '@/lib/crypto'
import prisma from '@/lib/prisma'

/** Binds the encrypted tokens to their owner, see `sealSecret`. */
export const integrationSecretContext = (userId: string) => `integrationTokens:${userId}`

/** Reads the `integrationTokens` column: encrypted JSON or, before 1.2.2, an object or its JSON. */
export async function parseIntegrationMeta(
  userId: string,
  raw: unknown,
): Promise<Record<string, unknown>> {
  try {
    const value =
      typeof raw === 'string'
        ? JSON.parse(await openSecret(raw, integrationSecretContext(userId)))
        : raw
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Tokens of the person's integrations (Google Calendar, Gmail, Readwise), decrypted. */
export async function readIntegrationMeta(userId: string): Promise<Record<string, unknown>> {
  const settings = await prisma.userAISettings.findUnique({
    where: { userId },
    select: { integrationTokens: true },
  })
  return parseIntegrationMeta(userId, settings?.integrationTokens)
}

export async function writeIntegrationMeta(userId: string, meta: Record<string, unknown>) {
  const integrationTokens = await sealSecret(JSON.stringify(meta), integrationSecretContext(userId))
  await prisma.userAISettings.upsert({
    where: { userId },
    update: { integrationTokens },
    create: { userId, integrationTokens },
  })
}
