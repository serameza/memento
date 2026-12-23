'use server'

import { headers } from 'next/headers'
import { AuthError, CredentialsSignin } from 'next-auth'
import { signIn } from '@/auth'
import { isDemoMode } from '@/lib/demo/mode'
import { detectUserLanguage, parseAcceptLanguage } from '@/lib/i18n/detect-user-language'

/** Each code has its text under `demo` in the locales. */
type DemoError = 'tooMany' | 'failed'

/** « Try the demo »: opens a temporary account with example notes, then its first page (app/page.tsx). */
export async function startDemo(): Promise<DemoError | undefined> {
  if (!isDemoMode()) return 'failed'
  try {
    const language = await detectUserLanguage(
      parseAcceptLanguage((await headers()).get('accept-language')),
    )
    await signIn('demo', { language, redirectTo: '/' })
  } catch (error) {
    // A successful sign-in redirects, which Next.js does with an error that must go through.
    if (!(error instanceof AuthError)) throw error
    if (error instanceof CredentialsSignin && error.code === 'tooMany') return 'tooMany'
    console.error('[demo] not started:', error)
    return 'failed'
  }
}
