import { randomBytes, timingSafeEqual } from 'crypto'
import type { NextRequest, NextResponse } from 'next/server'

const MAX_AGE_SECONDS = 600

function cookieName(provider: string): string {
  return `oauth_state_${provider}`
}

/** Random OAuth `state`; bind it to the browser with `setOAuthStateCookie` (CSRF protection). */
export function createOAuthState(): string {
  return randomBytes(32).toString('base64url')
}

export function setOAuthStateCookie(res: NextResponse, provider: string, state: string): void {
  res.cookies.set(cookieName(provider), state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/integrations',
    maxAge: MAX_AGE_SECONDS,
  })
}

/** True when the callback `state` matches the cookie set when the flow started. */
export function verifyOAuthState(
  req: NextRequest,
  provider: string,
  state: string | null,
): boolean {
  const expected = req.cookies.get(cookieName(provider))?.value
  if (!state || !expected) return false
  const a = Buffer.from(state)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function clearOAuthState(res: NextResponse, provider: string): void {
  res.cookies.set(cookieName(provider), '', { path: '/api/integrations', maxAge: 0 })
}
