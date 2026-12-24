import { Prisma } from '@prisma/client'
import { configSecretContext, isSecretConfigKey } from '@/lib/config'
import { hasEncryptionKey, isSealed, sealSecret } from '@/lib/crypto'
import { integrationSecretContext } from '@/lib/integrations/integration-tokens'
import prisma from '@/lib/prisma'

/**
 * Before 1.2.2, the API keys and passwords typed in Admin → Settings and the tokens of the
 * integrations were stored as they were. Encrypts what an older version left behind.
 * Safe to run at every start, and on several servers at once: a value that changed in the meantime
 * is left alone.
 */
export async function sealStoredSecrets(): Promise<void> {
  if (!hasEncryptionKey()) {
    console.warn(
      '[secrets] MASTER_ENCRYPTION_KEY is not set (minimum 32 characters): API keys and passwords cannot be saved.',
    )
    return
  }
  try {
    const sealed = (await sealSettings()) + (await sealIntegrations())
    if (sealed > 0) console.log(`[secrets] Encrypted ${sealed} value(s) saved by an older version.`)
    await forgetSignInTokens()
  } catch (error) {
    // The app still reads values that are not encrypted: it can start, and tries again next time.
    console.error('[secrets] Could not encrypt the values saved by an older version:', error)
  }
}

async function sealSettings(): Promise<number> {
  let count = 0
  for (const { key, value } of await prisma.systemConfig.findMany()) {
    if (!value || !isSecretConfigKey(key) || isSealed(value)) continue
    const updated = await prisma.systemConfig.updateMany({
      where: { key, value },
      data: { value: await sealSecret(value, configSecretContext(key)) },
    })
    count += updated.count
  }
  return count
}

async function sealIntegrations(): Promise<number> {
  let count = 0
  const rows = await prisma.userAISettings.findMany({
    where: { integrationTokens: { not: Prisma.AnyNull } },
    select: { userId: true, integrationTokens: true },
  })
  for (const { userId, integrationTokens } of rows) {
    if (integrationTokens === null || isSealed(integrationTokens)) continue
    // The column holds either an object or its JSON text.
    const text =
      typeof integrationTokens === 'string' ? integrationTokens : JSON.stringify(integrationTokens)
    const updated = await prisma.userAISettings.updateMany({
      where: { userId, integrationTokens: { equals: integrationTokens } },
      data: { integrationTokens: await sealSecret(text, integrationSecretContext(userId)) },
    })
    count += updated.count
  }
  return count
}

/** Tokens from "Continue with Google": Memento never uses them once the person is signed in. */
async function forgetSignInTokens(): Promise<void> {
  await prisma.account.updateMany({
    where: {
      OR: [
        { access_token: { not: null } },
        { refresh_token: { not: null } },
        { id_token: { not: null } },
      ],
    },
    data: { access_token: null, refresh_token: null, id_token: null },
  })
}
