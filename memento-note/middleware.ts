import NextAuth from 'next-auth'
import { authConfig } from './auth.config'

// NOTE: NextAuth middleware API may change in Next.js 16+.
// See: https://nextjs.org/docs/app/building-your-application/routing/middleware
export default NextAuth(authConfig).auth

export const config = {
  // https://nextjs.org/docs/app/building-your-application/routing/middleware#matcher
  matcher: [
    '/((?!api|mcp|_next/static|_next/image|uploads|vendor|.*\\.(?:png|json|webmanifest|svg|ico|jpg|jpeg|webp|woff2?)$).*)',
  ],
}
