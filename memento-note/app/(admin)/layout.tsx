import { AdminProvidersWrapper } from '@/components/admin-providers-wrapper'
import { headers } from 'next/headers'
import { auth } from '@/auth'
import { getAISettings } from '@/app/actions/ai-settings'
import { detectUserLanguage, parseAcceptLanguage } from '@/lib/i18n/detect-user-language'
import { isSupportedLanguage } from '@/lib/i18n/languages'
import { loadTranslations } from '@/lib/i18n/load-translations'

// No <Suspense> here intentionally: combining a Suspense boundary with <Link>
// components inside the subtree triggers a React production-only bug (React
// issue #33580, Next.js issue #63388) causing Error #310 "too many re-renders".
export default async function AdminGroupLayout({ children }: { children: React.ReactNode }) {
  const headersList = await headers()
  const browserLang = parseAcceptLanguage(headersList.get('accept-language'))
  const session = await auth()
  const aiSettings = session?.user?.id ? await getAISettings(session.user.id) : null
  const chosenLanguage = aiSettings?.preferredLanguage
  const languageFromAccount = isSupportedLanguage(chosenLanguage)
  const initialLanguage = languageFromAccount
    ? chosenLanguage
    : await detectUserLanguage(browserLang)
  const initialTranslations = await loadTranslations(initialLanguage)

  return (
    <AdminProvidersWrapper
      initialLanguage={initialLanguage}
      languageFromAccount={languageFromAccount}
      initialTranslations={initialTranslations}
    >
      {children}
    </AdminProvidersWrapper>
  )
}
