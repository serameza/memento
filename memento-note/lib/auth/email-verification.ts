import prisma from '@/lib/prisma'
import { sendEmail } from '@/lib/mail'
import { getSystemConfig } from '@/lib/config'
import { renderEmail } from '@/lib/email-template'
import { getServerTranslator } from '@/lib/i18n/server-translator'
import { siteOrigin } from '@/lib/seo/site'
import { maybeBootstrapAdmin } from '@/lib/auth/admin-bootstrap'

const VERIFY_PREFIX = 'email-verify:'
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000 // 24h

function generateVerificationToken(): string {
  const array = new Uint8Array(32)
  globalThis.crypto.getRandomValues(array)
  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function identifierForEmail(email: string): string {
  return `${VERIFY_PREFIX}${email.toLowerCase()}`
}

async function createEmailVerificationToken(email: string): Promise<string> {
  const normalized = email.toLowerCase()
  const identifier = identifierForEmail(normalized)
  const token = generateVerificationToken()
  const expires = new Date(Date.now() + TOKEN_TTL_MS)

  // Replace any pending tokens for this email
  await prisma.verificationToken.deleteMany({ where: { identifier } })
  await prisma.verificationToken.create({
    data: { identifier, token, expires },
  })

  return token
}

export async function sendVerificationEmail({
  email,
  name,
}: {
  email: string
  name?: string | null
}): Promise<{ success: boolean; error?: string }> {
  const token = await createEmailVerificationToken(email)
  const t = await getServerTranslator()

  const html = renderEmail({
    title: t('serverMessages.mailVerifyTitle'),
    paragraphs: [
      name?.trim()
        ? t('serverMessages.agentMailGreetingName', { name: name.trim() })
        : t('serverMessages.agentMailGreeting'),
      t('serverMessages.mailVerifyBody'),
    ],
    action: {
      label: t('serverMessages.mailVerifyButton'),
      href: `${siteOrigin()}/verify-email?token=${token}`,
    },
    footer: t('serverMessages.mailFooter', { server: new URL(siteOrigin()).host }),
  })
  const sysConfig = await getSystemConfig()
  const emailProvider = (sysConfig.EMAIL_PROVIDER || 'auto') as 'resend' | 'smtp' | 'auto'

  return sendEmail(
    { to: email.toLowerCase(), subject: t('serverMessages.mailVerifySubject'), html },
    emailProvider,
  )
}

export async function verifyEmailToken(
  token: string,
): Promise<{ success: true } | { success: false; error: 'invalid' | 'expired' }> {
  if (!token) return { success: false, error: 'invalid' }

  const record = await prisma.verificationToken.findFirst({
    where: { token },
  })

  if (!record || !record.identifier.startsWith(VERIFY_PREFIX)) {
    return { success: false, error: 'invalid' }
  }

  if (record.expires < new Date()) {
    await prisma.verificationToken.deleteMany({
      where: { identifier: record.identifier },
    })
    return { success: false, error: 'expired' }
  }

  const email = record.identifier.slice(VERIFY_PREFIX.length)
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    return { success: false, error: 'invalid' }
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: new Date() },
    }),
    prisma.verificationToken.deleteMany({
      where: { identifier: record.identifier },
    }),
  ])
  await maybeBootstrapAdmin(user.id, user.email)

  return { success: true }
}

/**
 * Resend verification for an unverified password account.
 * Always returns success to avoid email enumeration when the address is unknown.
 */
export async function resendVerificationEmail(
  email: string,
): Promise<{ success: boolean; error?: string }> {
  const normalized = email.toLowerCase().trim()
  if (!normalized) return { error: 'missing_email', success: false }

  const user = await prisma.user.findUnique({ where: { email: normalized } })
  if (!user || !user.password) {
    return { success: true }
  }
  if (user.emailVerified) {
    return { success: true }
  }

  const result = await sendVerificationEmail({
    email: user.email,
    name: user.name,
  })
  if (!result.success) {
    return { success: false, error: 'send_failed' }
  }
  return { success: true }
}
