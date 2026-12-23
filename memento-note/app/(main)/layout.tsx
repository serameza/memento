import { Suspense } from 'react'
import { Sidebar } from '@/components/sidebar'
import { ProvidersWrapper } from '@/components/providers-wrapper'
import { auth } from '@/auth'
import { headers } from 'next/headers'
import { detectUserLanguage, parseAcceptLanguage } from '@/lib/i18n/detect-user-language'
import { isSupportedLanguage } from '@/lib/i18n/languages'
import { loadTranslations, getTranslationValue } from '@/lib/i18n/load-translations'
import { getAISettings } from '@/app/actions/ai-settings'
import { ensureWelcomeNotes } from '@/lib/onboarding/welcome-notes'
import { AIChatLayoutBridge } from '@/components/ai-chat-layout-bridge'
import { DemoAssistant } from '@/components/demo-assistant'
import { demoSignUpUrl, isDemoMode } from '@/lib/demo/mode'
import { MobileNavigationBar } from '@/components/mobile-navigation-bar'
import { MobileBottomNav } from '@/components/mobile-bottom-nav'
import { AppUiScope } from '@/components/app-ui-scope'

export default async function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const headersList = await headers()
  const browserLang = parseAcceptLanguage(headersList.get('accept-language'))

  const session = await auth()
  const aiSettings = session?.user?.id ? await getAISettings(session.user.id) : null
  const chosenLanguage = aiSettings?.preferredLanguage
  const languageFromAccount = isSupportedLanguage(chosenLanguage)
  const initialLanguage = languageFromAccount
    ? chosenLanguage
    : await detectUserLanguage(browserLang)

  const user = session?.user as { id?: string; onboardingCompleted?: boolean } | undefined
  if (user?.id && user.onboardingCompleted === false) {
    await ensureWelcomeNotes(user.id, initialLanguage)
  }

  const initialTranslations = await loadTranslations(initialLanguage)

  const showAIAssistant = aiSettings?.paragraphRefactor !== false
  const showLabs = aiSettings?.showLabs === true

  return (
    <ProvidersWrapper
      initialLanguage={initialLanguage}
      languageFromAccount={languageFromAccount}
      initialTranslations={initialTranslations}
      initialAiProcessingConsent={aiSettings?.aiProcessingConsent === true}
      showLabs={showLabs}
    >
      {/* Inset canvas: the sidebar sits on the app shell, the active view floats in a panel. */}
      <div className="app-ui flex h-screen overflow-hidden bg-shell text-foreground">
        <AppUiScope />
        <Suspense fallback={<div className="hidden w-[272px] shrink-0 md:block" />}>
          <Sidebar user={session?.user} showLabs={showLabs} demoSignUpUrl={demoSignUpUrl()} />
        </Suspense>

        <main
          id="main-content"
          className="app-canvas relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto scroll-smooth bg-background max-md:pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:my-2 md:me-2 md:rounded-2xl md:border md:border-canvas-border md:shadow-canvas"
        >
          <Suspense fallback={<div className="h-12 shrink-0 border-b border-border md:hidden" />}>
            <MobileNavigationBar />
          </Suspense>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:z-[9999] focus:top-2 focus:left-2 focus:bg-brand-accent focus:text-white focus:px-4 focus:py-2 focus:rounded-lg focus:text-sm focus:font-bold"
          >
            {getTranslationValue(initialTranslations, 'common.skipToContent')}
          </a>
          {children}
        </main>

        {isDemoMode() ? <DemoAssistant /> : showAIAssistant && <AIChatLayoutBridge />}
        <Suspense fallback={null}>
          <MobileBottomNav />
        </Suspense>
      </div>
    </ProvidersWrapper>
  )
}
