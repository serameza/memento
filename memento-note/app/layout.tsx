import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Toaster } from '@/components/ui/toast'
import { SessionProviderWrapper } from '@/components/session-provider-wrapper'
import { getAISettings } from '@/app/actions/ai-settings'
import { getUserSettings } from '@/app/actions/user-settings'
import { ThemeInitializer } from '@/components/theme-initializer'
import { ThemeClassGuard } from '@/components/theme-class-guard'
import { DirectionInitializer } from '@/components/direction-initializer'
import { ErrorReporter } from '@/components/error-reporter'
import { auth } from '@/auth'
import type { CSSProperties } from 'react'
import { cookies, headers } from 'next/headers'
import { detectUserLanguage, parseAcceptLanguage } from '@/lib/i18n/detect-user-language'
import { normalizeThemeId, dataThemeFor, THEME_COOKIE_NAME } from '@/lib/apply-document-theme'
import { accentPaletteCss, ACCENT_PALETTE_STYLE_ID } from '@/lib/theme/accent-palette'
import { THEME_INIT_SCRIPT, DIRECTION_INIT_SCRIPT } from '@/lib/inline-boot-scripts'
import { SwCleanup } from '@/components/sw-cleanup'
import { siteOrigin } from '@/lib/seo/site'

import {
  Inter,
  JetBrains_Mono,
  Literata,
  Atkinson_Hyperlegible_Next,
  Newsreader,
} from 'next/font/google'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
})

// Preloaded on every page: Inter and the Latin part of Newsreader only. The browser fetches the
// other fonts, and the other alphabets of these two, when a text on screen needs them.
// Literata: small serif text and the « Serif » note font. Atkinson: loaded only when chosen.
const literata = Literata({
  subsets: ['latin', 'latin-ext', 'cyrillic', 'greek', 'vietnamese'],
  variable: '--font-literata',
  style: ['normal', 'italic'],
  axes: ['opsz'],
  preload: false,
})

// Newsreader: display serif of the app (titles), screen-optimised with an optical-size axis.
const newsreader = Newsreader({
  subsets: ['latin'],
  variable: '--font-newsreader',
  style: ['normal', 'italic'],
  axes: ['opsz'],
})

const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-atkinson',
  style: ['normal', 'italic'],
  preload: false,
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  weight: ['400', '500'],
  preload: false,
})

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: 'Memento',
  description: 'The notebook that writes, files and finds with you.',
  manifest: '/api/manifest',
  icons: {
    icon: '/icons/icon-512.svg',
    apple: '/icons/icon-512.svg',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Memento',
  },
}

export const viewport: Viewport = {
  themeColor: '#1C1C1C',
}

function serverHtmlThemeState(theme?: string | null): { className?: string; dataTheme?: string } {
  const t = normalizeThemeId(theme)
  // `auto` depends on the system setting: the boot script decides before the first paint.
  return {
    className: t === 'dark' || t === 'black' ? 'dark' : undefined,
    dataTheme: dataThemeFor(t) ?? undefined,
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const session = await auth()
  const userId = session?.user?.id

  const [aiSettings, userSettings, cookieStore, headersList] = await Promise.all([
    getAISettings(userId),
    getUserSettings(userId),
    cookies(),
    headers(),
  ])
  const language = await detectUserLanguage(parseAcceptLanguage(headersList.get('accept-language')))

  // Signed in: the account theme wins on every device (every theme control saves it).
  // Signed out: the device cookie, so public pages keep the last theme seen.
  const cookieTheme = cookieStore.get(THEME_COOKIE_NAME)?.value
  const resolvedTheme = normalizeThemeId(userId ? userSettings.theme || cookieTheme : cookieTheme)

  const htmlTheme = serverHtmlThemeState(resolvedTheme)
  const serverAccent = userSettings.accentColor ?? '#A47148'
  const serverTheme = resolvedTheme
  // 'auto': the server does not know prefers-color-scheme, the client script decides.
  const wantsDarkClass = resolvedTheme === 'dark' || resolvedTheme === 'black'
  const htmlStyle = {
    '--color-brand-accent': serverAccent,
    // Native scrollbars and inputs are painted in the right mode
    colorScheme: wantsDarkClass ? 'dark' : resolvedTheme === 'auto' ? undefined : 'light',
  } as CSSProperties

  return (
    <html
      lang={language}
      suppressHydrationWarning
      className={htmlTheme.className}
      data-theme={htmlTheme.dataTheme}
      data-server-theme={serverTheme}
      data-theme-source={userId ? 'account' : 'device'}
      data-server-accent={serverAccent}
      style={htmlStyle}
    >
      <head>
        {/* Inline boot scripts: no theme or RTL flash. */}
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script id="direction-init" dangerouslySetInnerHTML={{ __html: DIRECTION_INIT_SCRIPT }} />
        {/* Accent made readable on every background: see lib/theme/accent-palette.ts */}
        <style
          id={ACCENT_PALETTE_STYLE_ID}
          dangerouslySetInnerHTML={{ __html: accentPaletteCss(serverAccent) }}
        />
      </head>
      <body
        className={`${inter.className} ${inter.variable} [--font-memento-serif:var(--font-newsreader)] ${literata.variable} ${newsreader.variable} ${atkinson.variable} ${jetbrainsMono.variable} h-screen overflow-hidden bg-background text-foreground`}
      >
        <SessionProviderWrapper>
          <SwCleanup />
          <ErrorReporter />
          <DirectionInitializer />
          <ThemeInitializer
            theme={resolvedTheme}
            fontSize={aiSettings.fontSize}
            fontFamily={aiSettings.fontFamily}
            accentColor={userSettings.accentColor}
          />
          <ThemeClassGuard />
          {children}
          <Toaster />
        </SessionProviderWrapper>
      </body>
    </html>
  )
}
