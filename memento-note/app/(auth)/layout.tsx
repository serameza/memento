import { headers } from 'next/headers'
import { detectUserLanguage, parseAcceptLanguage } from '@/lib/i18n/detect-user-language'
import { textDirection } from '@/lib/i18n/languages'
import { AUTH_SECTIONS, loadTranslations, pickSections } from '@/lib/i18n/load-translations'
import { LanguageProvider } from '@/lib/i18n/LanguageProvider'
import { AuthShell } from '@/components/auth/auth-shell'
import { DemoPreview } from '@/components/auth/demo-preview'
import { LanguagePicker } from '@/components/auth/language-picker'
import { isDemoMode } from '@/lib/demo/mode'

export default async function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const headersList = await headers()
  const browserLang = parseAcceptLanguage(headersList.get('accept-language'))
  const initialLanguage = await detectUserLanguage(browserLang)
  const initialTranslations = pickSections(await loadTranslations(initialLanguage), AUTH_SECTIONS)

  return (
    <LanguageProvider
      initialLanguage={initialLanguage}
      initialTranslations={initialTranslations}
      partialTranslations
    >
      <AuthShell
        actions={isDemoMode() && <LanguagePicker />}
        dir={textDirection(initialLanguage)}
        preview={isDemoMode() && <DemoPreview language={initialLanguage} />}
      >
        {children}
      </AuthShell>
    </LanguageProvider>
  )
}
