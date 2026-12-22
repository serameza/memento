/**
 * i18n exports — client-safe barrel
 * Centralized internationalization system with JSON-based translations.
 *
 * detectUserLanguage is intentionally NOT re-exported here because it depends
 * on next/headers (server-only). Import it directly:
 *   import { detectUserLanguage } from '@/lib/i18n/detect-user-language'
 */

export { useLanguage } from './LanguageProvider'
export { loadTranslations, getTranslationValue, type SupportedLanguage } from './load-translations'
