import NextAuth from 'next-auth'
import { PrismaAdapter } from '@auth/prisma-adapter'
import type { Adapter } from 'next-auth/adapters'
import { authConfig } from './auth.config'
import prisma from '@/lib/prisma'
import { buildAuthProviders } from '@/lib/auth-providers'
import { logAuditEvent } from '@/lib/audit-log'
import { maybeBootstrapAdmin } from '@/lib/auth/admin-bootstrap'
import { isRegistrationOpen } from '@/lib/auth/registration-open'
import { isSeenStale, markUserSeen } from '@/lib/auth/last-seen'
import { isDemoOver } from '@/lib/demo/mode'

const prismaAdapter = PrismaAdapter(prisma)

/** Google's tokens are not kept: Memento never uses them once the person is signed in. */
const adapter: Adapter = {
  ...prismaAdapter,
  linkAccount: ({ access_token, refresh_token, id_token, ...account }) =>
    prismaAdapter.linkAccount!(account),
}

export const { auth, signIn, handlers } = NextAuth({
  ...authConfig,
  adapter,
  providers: buildAuthProviders(),
  events: {
    async createUser({ user }) {
      // Accounts created here come from Google OAuth: the address is proven.
      const promoted = user.id ? await maybeBootstrapAdmin(user.id, user.email) : false
      logAuditEvent({
        userId: user.id,
        action: 'USER_CREATED',
        metadata: promoted ? { email: user.email, role: 'ADMIN' } : { email: user.email },
      })
    },
    // After sign-in: here the user carries the Memento account id, even on a first Google
    // sign-in (in the signIn callback it is still the Google id).
    async signIn({ user, account }) {
      if (!user.id) return
      logAuditEvent({
        userId: user.id,
        action: 'LOGIN',
        metadata: { provider: account?.provider ?? 'credentials', email: user.email },
      })
      await markUserSeen(user.id)
    },
    async signOut(message) {
      const userId =
        'token' in message && message.token?.sub
          ? message.token.sub
          : 'session' in message && message.session?.userId
            ? message.session.userId
            : null

      if (!userId) return

      logAuditEvent({ userId, action: 'LOGOUT' })

      await prisma.$transaction([
        prisma.user.update({
          where: { id: userId },
          data: { sessionVersion: { increment: 1 } },
        }),
        prisma.session.deleteMany({ where: { userId } }),
      ])
    },
  },
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account }) {
      if (account?.provider === 'google' && user.email) {
        const existing = await prisma.user.findUnique({
          where: { email: user.email.toLowerCase() },
        })
        if (existing) await maybeBootstrapAdmin(existing.id, existing.email)
        // "Continue with Google" creates an account: not possible when registration is closed.
        else if (!(await isRegistrationOpen())) return '/login?error=RegistrationClosed'
      }
      return true
    },
    async jwt({ token, user, trigger, session }) {
      if (trigger === 'update' && session) {
        if ('aiSessionConsent' in session)
          token.aiSessionConsent = session.aiSessionConsent === true
        if ('onboardingCompleted' in session)
          token.onboardingCompleted = session.onboardingCompleted === true
        return token
      }
      if (user?.id) {
        token.id = user.id
        token.aiSessionConsent = false
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: {
            role: true,
            sessionVersion: true,
            onboardingCompleted: true,
            demoExpiresAt: true,
          },
        })
        if (!dbUser) return null
        if (dbUser.demoExpiresAt) token.demoExpiresAt = dbUser.demoExpiresAt.getTime()
        token.role = dbUser.role
        token.sessionVersion = dbUser.sessionVersion
        token.onboardingCompleted = dbUser.onboardingCompleted
      } else if (isDemoOver(token.demoExpiresAt)) {
        return null
      } else if (token.sub) {
        const dbUser = await prisma.user.findUnique({
          where: { id: token.sub },
          select: { role: true, sessionVersion: true, onboardingCompleted: true, lastSeenAt: true },
        })
        if (!dbUser) return null
        if (isSeenStale(dbUser.lastSeenAt)) void markUserSeen(token.sub)
        if (
          typeof token.sessionVersion === 'number' &&
          token.sessionVersion !== dbUser.sessionVersion
        ) {
          return null
        }
        token.id = token.sub
        token.role = dbUser.role
        token.sessionVersion = dbUser.sessionVersion
        token.onboardingCompleted = dbUser.onboardingCompleted
      }
      return token
    },
  },
})
