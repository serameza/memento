'use server'

import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import { getSystemConfig, configSecretContext, isSecretConfigKey } from '@/lib/config'
import { MissingEncryptionKeyError, sealSecret } from '@/lib/crypto'
import { sendEmail } from '@/lib/mail'
import { revalidatePath } from 'next/cache'

async function checkAdmin() {
  const session = await auth()
  if (!session?.user?.id || (session.user as any).role !== 'ADMIN') {
    throw new Error('Unauthorized: Admin access required')
  }
  return session
}

export async function testEmail(provider: 'resend' | 'smtp' = 'smtp') {
  const session = await checkAdmin()
  const email = session.user?.email

  if (!email) throw new Error('No admin email found')

  const subject = provider === 'resend' ? 'Memento Resend Test' : 'Memento SMTP Test'

  const html =
    provider === 'resend'
      ? '<p>This is a test email from your Memento instance. <strong>Resend is working!</strong></p>'
      : '<p>This is a test email from your Memento instance. <strong>SMTP is working!</strong></p>'

  const result = await sendEmail(
    {
      to: email,
      subject,
      html,
    },
    provider,
  )

  return result
}

/**
 * Settings shown on the admin page. Secrets stay on the server: the page only learns which ones
 * are saved.
 */
export async function getAdminConfig() {
  await checkAdmin()
  const settings: Record<string, string> = {}
  const savedSecrets: string[] = []
  for (const [key, value] of Object.entries(await getSystemConfig())) {
    if (isSecretConfigKey(key)) {
      if (value) savedSecrets.push(key)
    } else if (/^[A-Z]/.test(key)) {
      // Other rows of this table (MCP keys) belong to their owners.
      settings[key] = value
    }
  }
  return { settings, savedSecrets }
}

/** Keys that may be cleared (empty string) to fall back to chat / defaults. */
const CLEARABLE_CONFIG_KEYS = new Set(['AI_PROVIDER_SLIDES', 'AI_MODEL_SLIDES'])

export async function updateSystemConfig(data: Record<string, string>) {
  await checkAdmin()

  try {
    // Filter out empty values but keep 'false' as valid.
    // Slides provider/model may be empty intentionally (= use Chat fallback).
    const toUpsert: Record<string, string> = {}
    const toDelete: string[] = []

    for (const [key, value] of Object.entries(data)) {
      if (value === null || value === undefined) continue
      if (value === '' && CLEARABLE_CONFIG_KEYS.has(key)) {
        toDelete.push(key)
        continue
      }
      if (value === '') continue
      toUpsert[key] = isSecretConfigKey(key)
        ? await sealSecret(value, configSecretContext(key))
        : value
    }

    const operations = [
      ...Object.entries(toUpsert).map(([key, value]) =>
        prisma.systemConfig.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        }),
      ),
      ...toDelete.map((key) => prisma.systemConfig.deleteMany({ where: { key } })),
    ]

    if (operations.length > 0) {
      await prisma.$transaction(operations)
    }

    revalidatePath('/admin/settings')
    return { success: true }
  } catch (error) {
    if (error instanceof MissingEncryptionKeyError) return { error: 'ENCRYPTION_KEY_MISSING' }
    console.error('Failed to update settings:', error)
    return { error: 'Failed to update settings' }
  }
}
