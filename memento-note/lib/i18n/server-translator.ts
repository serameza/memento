import { headers } from 'next/headers'
import { detectUserLanguage, parseAcceptLanguage } from './detect-user-language'
import { getTranslationValue, loadTranslations } from './load-translations'

/** `t()` for server code outside the language provider (page metadata, e-mails), in the visitor's language. */
export async function getServerTranslator() {
  const language = await detectUserLanguage(
    parseAcceptLanguage((await headers()).get('accept-language')),
  )
  const translations = await loadTranslations(language)
  return (key: string, params: Record<string, string | number> = {}) =>
    Object.entries(params).reduce(
      (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
      getTranslationValue(translations, key),
    )
}
