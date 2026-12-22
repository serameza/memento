import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { detectUserLanguage, parseAcceptLanguage } from '@/lib/i18n/detect-user-language'
import { getTranslationValue, loadTranslations } from '@/lib/i18n/load-translations'
import { textDirection } from '@/lib/i18n/languages'

export const metadata: Metadata = {
  title: '404 — Memento',
  robots: { index: false, follow: false },
}

export default async function NotFound() {
  const language = await detectUserLanguage(
    parseAcceptLanguage((await headers()).get('accept-language')),
  )
  const translations = await loadTranslations(language)
  const t = (key: string) => getTranslationValue(translations, `notFound.${key}`)

  return (
    <main
      dir={textDirection(language)}
      className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center text-foreground"
    >
      <p className="mb-3 font-mono text-sm text-muted-foreground">404</p>
      <h1 className="font-reading text-3xl font-medium tracking-tight">{t('title')}</h1>
      <p className="mt-3 max-w-md text-muted-foreground">{t('description')}</p>
      <Link
        href="/"
        className="mt-8 inline-flex h-9 items-center rounded-full bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {t('home')}
      </Link>
    </main>
  )
}
