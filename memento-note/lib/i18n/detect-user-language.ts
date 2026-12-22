/**
 * Detect user's preferred language.
 * Priority:
 * 0. user-language cookie (explicit user choice, synced with localStorage)
 * 1. Most common language among user's notes (DB GROUP BY)
 * 2. Browser language hint (passed from server component via Accept-Language)
 * 3. Default: 'en'
 *
 * SERVER ONLY — uses next/headers and Prisma. Never import from client components.
 */
import 'server-only'

import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { unstable_cache } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { isSupportedLanguage, type SupportedLanguage } from './languages'

/**
 * Parse an Accept-Language header string and find the best matching supported language
 */
export function parseAcceptLanguage(acceptLanguage: string | null): SupportedLanguage | null {
  if (!acceptLanguage) return null

  // Parse Accept-Language: "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7"
  const languages = acceptLanguage
    .split(',')
    .map((lang) => {
      const [code, q] = lang.trim().split(';q=')
      return { code: code.trim().toLowerCase(), quality: q ? parseFloat(q) : 1.0 }
    })
    .sort((a, b) => b.quality - a.quality)

  for (const { code } of languages) {
    if (isSupportedLanguage(code)) {
      return code as SupportedLanguage
    }
    const base = code.split('-')[0]
    if (isSupportedLanguage(base)) {
      return base as SupportedLanguage
    }
  }

  return null
}

const notesLanguage = unstable_cache(
  async (userId: string): Promise<SupportedLanguage | null> => {
    try {
      const result = await prisma.note.groupBy({
        by: ['language'],
        where: {
          userId,
          language: { not: null },
        },
        _sum: { languageConfidence: true },
        _count: true,
        orderBy: { _sum: { languageConfidence: 'desc' } },
        take: 1,
      })

      if (result.length > 0 && result[0].language) {
        const topLanguage = result[0].language as SupportedLanguage
        if (isSupportedLanguage(topLanguage)) {
          return topLanguage
        }
      }

      return null
    } catch (error) {
      console.error('Error detecting user language from notes:', error)
      return null
    }
  },
  ['user-language'],
  { tags: ['user-language'] },
)

/**
 * Language to write in for a user when there is no request, as in scheduled jobs: the one chosen in
 * the settings, else the main language of their notes, else English.
 */
export async function languageOfUser(userId: string): Promise<SupportedLanguage> {
  const settings = await prisma.userAISettings
    .findUnique({ where: { userId }, select: { preferredLanguage: true } })
    .catch(() => null)
  const chosen = settings?.preferredLanguage
  if (chosen && isSupportedLanguage(chosen)) return chosen as SupportedLanguage
  return (await notesLanguage(userId)) ?? 'en'
}

/**
 * Detect user language.
 * @param browserLanguageHint - Optional browser language parsed from Accept-Language header.
 *                               Should be passed from server components that have access to headers().
 */
export async function detectUserLanguage(
  browserLanguageHint?: SupportedLanguage | null,
): Promise<SupportedLanguage> {
  // 0. Cookie has highest priority — set by the client when user picks a language.
  //    This guarantees server and client agree on the language (no hydration mismatch).
  try {
    const cookieStore = await cookies()
    const cookieLang = cookieStore.get('user-language')?.value
    if (cookieLang && isSupportedLanguage(cookieLang)) {
      return cookieLang as SupportedLanguage
    }
  } catch {
    // cookies() is unavailable outside a request
  }

  const session = await auth()

  if (!session?.user?.id) {
    if (browserLanguageHint) return browserLanguageHint
    try {
      return parseAcceptLanguage((await headers()).get('accept-language')) || 'en'
    } catch {
      return 'en'
    }
  }

  // 1. Try to detect from user's notes
  const noteLanguage = await notesLanguage(session.user.id)
  if (noteLanguage) {
    return noteLanguage
  }

  // 2. Fall back to browser language hint (read from the request when the caller passed none)
  if (browserLanguageHint) {
    return browserLanguageHint
  }
  try {
    const fromRequest = parseAcceptLanguage((await headers()).get('accept-language'))
    if (fromRequest) return fromRequest
  } catch {
    // headers() is unavailable outside a request
  }

  // 3. Default
  return 'en'
}
