'use server'

import { verifyEmailToken, resendVerificationEmail } from '@/lib/auth/email-verification'
import { rateLimit, rateLimitByIp } from '@/lib/rate-limit'

export async function confirmEmail(token: string) {
  return verifyEmailToken(token)
}

export async function resendSignupVerification(email: string) {
  // Checked before the account is looked up: the answer says nothing about the address.
  const allowed =
    (await rateLimitByIp('verify-email', 10, 3600)).allowed &&
    (await rateLimit(String(email).toLowerCase().trim(), 'verify-email', 5, 3600)).allowed
  if (!allowed) return { success: false, error: 'send_failed' }
  return resendVerificationEmail(email)
}
