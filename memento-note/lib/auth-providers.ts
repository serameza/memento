import Google from 'next-auth/providers/google'
import Credentials from 'next-auth/providers/credentials'
import { CredentialsSignin } from 'next-auth'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { createDemoAccount } from '@/lib/demo/create-account'
import { isDemoMode } from '@/lib/demo/mode'
import { isSupportedLanguage } from '@/lib/i18n/languages'
import prisma from '@/lib/prisma'
import { clearLoginFailures, isLoginLocked, recordLoginFailure } from '@/lib/rate-limit'

class TooManyDemosError extends CredentialsSignin {
  code = 'tooMany'
}

/** Signs a visitor in to a new temporary account, with example notes in `language`. */
const demoProvider = () =>
  Credentials({
    id: 'demo',
    name: 'Demo',
    credentials: { language: {} },
    async authorize({ language }) {
      const code = String(language)
      const account = await createDemoAccount(isSupportedLanguage(code) ? code : 'en')
      if (account === 'tooMany') throw new TooManyDemosError()
      return account
    },
  })

export function buildAuthProviders() {
  // The demo has no other way in: nobody can reach an administrator account there.
  if (isDemoMode()) return [demoProvider()]

  const providers = []

  if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
    const googlePrompt = process.env.AUTH_GOOGLE_PROMPT === 'login' ? 'login' : 'select_account'

    providers.push(
      Google({
        clientId: process.env.AUTH_GOOGLE_ID,
        clientSecret: process.env.AUTH_GOOGLE_SECRET,
        authorization: {
          params: {
            prompt: googlePrompt,
            access_type: 'online',
          },
        },
      }),
    )
  }

  providers.push(
    Credentials({
      async authorize(credentials) {
        try {
          const parsedCredentials = z
            .object({ email: z.string().email(), password: z.string().min(1) })
            .safeParse(credentials)

          if (!parsedCredentials.success) {
            return null
          }

          const { email, password } = parsedCredentials.data

          if (await isLoginLocked(email)) {
            return null
          }

          const user = await prisma.user.findUnique({
            where: { email: email.toLowerCase() },
          })

          if (!user || !user.password) {
            await recordLoginFailure(email)
            return null
          }

          const passwordsMatch = await bcrypt.compare(password, user.password)

          if (!passwordsMatch) {
            await recordLoginFailure(email)
            return null
          }
          await clearLoginFailures(email)

          // Password accounts must confirm email (Google OAuth sets emailVerified).
          if (!user.emailVerified) {
            throw new Error('EMAIL_NOT_VERIFIED')
          }

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
          }
        } catch (err) {
          if (err instanceof Error && err.message === 'EMAIL_NOT_VERIFIED') {
            throw err
          }
          return null
        }
      },
    }),
  )

  return providers
}

export function isGoogleAuthEnabled() {
  return !isDemoMode() && Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET)
}
