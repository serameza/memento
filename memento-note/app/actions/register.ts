'use server'

import bcrypt from 'bcryptjs'
import prisma from '@/lib/prisma'
import { z } from 'zod'
import { redirect } from 'next/navigation'
import { isRegistrationOpen } from '@/lib/auth/registration-open'
import { MIN_PASSWORD_LENGTH } from '@/lib/auth/password'
import { isMailConfigured } from '@/lib/mail'
import { rateLimitByIp } from '@/lib/rate-limit'
import { sendVerificationEmail } from '@/lib/auth/email-verification'

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(MIN_PASSWORD_LENGTH),
  name: z.string().trim().min(2),
})

/** Each code has its text under `auth.registerErrors` in the locales. */
type RegisterError = 'closed' | 'invalid' | 'mismatch' | 'tooManyAttempts' | 'emailTaken' | 'failed'

export async function register(
  _previous: RegisterError | undefined,
  formData: FormData,
): Promise<RegisterError | undefined> {
  if (!(await isRegistrationOpen())) {
    return 'closed'
  }

  const validatedFields = RegisterSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
    name: formData.get('name'),
  })

  if (!validatedFields.success) {
    return 'invalid'
  }

  if (formData.get('confirmPassword') !== validatedFields.data.password) return 'mismatch'

  if (!(await rateLimitByIp('register', 10, 3600)).allowed) {
    return 'tooManyAttempts'
  }

  const { email, password, name } = validatedFields.data
  const normalizedEmail = email.toLowerCase()
  let mustVerifyEmail = true

  try {
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } })
    if (existingUser) {
      return 'emailTaken'
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    // The first account administers the server. Without a mail server nobody could receive a
    // verification link, so accounts are usable right away.
    const isFirstAccount = (await prisma.user.count()) === 0
    mustVerifyEmail = !isFirstAccount && (await isMailConfigured())

    await prisma.user.create({
      data: {
        email: normalizedEmail,
        password: hashedPassword,
        name,
        role: isFirstAccount ? 'ADMIN' : 'USER',
        emailVerified: mustVerifyEmail ? null : new Date(),
      },
    })

    if (mustVerifyEmail) {
      const mailResult = await sendVerificationEmail({
        email: normalizedEmail,
        name,
      })

      if (!mailResult.success) {
        console.error('[register] verification email failed:', mailResult.error)
      }
    }
  } catch (error) {
    console.error('Registration Error:', error)
    return 'failed'
  }

  redirect(mustVerifyEmail ? `/check-email?email=${encodeURIComponent(normalizedEmail)}` : '/login')
}
