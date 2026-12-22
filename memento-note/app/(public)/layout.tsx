import { headers } from 'next/headers'
import { PublishedPageProviders } from '@/components/published-page-providers'
import { detectUserLanguage, parseAcceptLanguage } from '@/lib/i18n/detect-user-language'
import { PUBLIC_SECTIONS, loadTranslations, pickSections } from '@/lib/i18n/load-translations'

/**
 * The root body is one screen high with hidden overflow (for the signed-in application).
 * Published pages scroll in the document instead: the browser then folds its address bar on
 * phones, prints the whole page and restores the scroll position on « back ».
 */
const DOCUMENT_SCROLL_CSS =
  'html{scroll-padding-top:5.5rem}body{height:auto;min-height:100dvh;overflow:visible}'

export default async function PublishedPagesLayout({ children }: { children: React.ReactNode }) {
  const headersList = await headers()
  const language = await detectUserLanguage(parseAcceptLanguage(headersList.get('accept-language')))
  const translations = pickSections(await loadTranslations(language), PUBLIC_SECTIONS)

  return (
    <PublishedPageProviders initialLanguage={language} initialTranslations={translations}>
      <style dangerouslySetInnerHTML={{ __html: DOCUMENT_SCROLL_CSS }} />
      {children}
    </PublishedPageProviders>
  )
}
