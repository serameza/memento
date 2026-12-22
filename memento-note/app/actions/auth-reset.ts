'use server'

import prisma from '@/lib/prisma'
import { sendEmail } from '@/lib/mail'
import { getSystemConfig } from '@/lib/config'
import bcrypt from 'bcryptjs'
import { renderEmail } from '@/lib/email-template'
import { getServerTranslator } from '@/lib/i18n/server-translator'
import { siteOrigin } from '@/lib/seo/site'
import { createHash } from 'crypto'
import { rateLimit, rateLimitByIp } from '@/lib/rate-limit'
import { MIN_PASSWORD_LENGTH } from '@/lib/auth/password'

function hashResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

// Simple helper to generate a token without heavy external dependencies
function generateToken() {
  const array = new Uint8Array(32)
  globalThis.crypto.getRandomValues(array)
  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

type ForgotPasswordResult =
  { success: true } | { success: false; error: 'tooManyAttempts' | 'failed' }
type ResetPasswordResult = { success: true } | { success: false; error: 'invalidLink' | 'failed' }

export async function forgotPassword(email: string): Promise<ForgotPasswordResult> {
  if (!email) return { success: false, error: 'failed' }

  try {
    // Checked before the account is looked up: the answer says nothing about the address.
    const allowed =
      (await rateLimitByIp('forgot-password', 10, 3600)).allowed &&
      (await rateLimit(String(email).toLowerCase().trim(), 'forgot-password', 5, 3600)).allowed
    if (!allowed) return { success: false, error: 'tooManyAttempts' }

    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } })
    if (!user) {
      // For security reasons, don't reveal whether the email exists
      return { success: true }
    }

    const token = generateToken()
    const expiry = new Date(Date.now() + 3600000) // 1 hour

    await prisma.user.update({
      where: { id: user.id },
      data: {
        // Only the hash is stored: a database leak must not allow password resets.
        resetToken: hashResetToken(token),
        resetTokenExpiry: expiry,
      },
    })

    const t = await getServerTranslator()
    const html = renderEmail({
      title: t('resetPassword.title'),
      paragraphs: [t('serverMessages.mailResetBody')],
      action: {
        label: t('resetPassword.resetPassword'),
        href: `${siteOrigin()}/reset-password?token=${token}`,
      },
      footer: t('serverMessages.mailFooter', { server: new URL(siteOrigin()).host }),
    })

    const sysConfig = await getSystemConfig()
    const emailProvider = (sysConfig.EMAIL_PROVIDER || 'auto') as 'resend' | 'smtp' | 'auto'

    const mail = await sendEmail(
      {
        to: user.email,
        subject: t('serverMessages.mailResetSubject'),
        html,
      },
      emailProvider,
    )
    // The visitor always gets the same answer; only the server log says that the e-mail did not leave.
    if (!mail.success) console.error('Password reset e-mail not sent:', mail.error)

    return { success: true }
  } catch (error) {
    console.error('Forgot password error:', error)
    return { success: false, error: 'failed' }
  }
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<ResetPasswordResult> {
  if (!token || !newPassword || newPassword.length < MIN_PASSWORD_LENGTH)
    return { success: false, error: 'failed' }

  try {
    const user = await prisma.user.findUnique({
      where: { resetToken: hashResetToken(token) },
    })

    if (!user || !user.resetTokenExpiry || user.resetTokenExpiry < new Date()) {
      return { success: false, error: 'invalidLink' }
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10)

    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpiry: null,
        // Sign out every existing session (a reset often follows an account takeover).
        sessionVersion: { increment: 1 },
      },
    })

    return { success: true }
  } catch (error) {
    console.error('Reset password error:', error)
    return { success: false, error: 'failed' }
  }
}
