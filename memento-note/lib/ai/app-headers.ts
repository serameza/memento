import { siteOrigin } from '@/lib/seo/site'

/** OpenRouter asks applications to say who they are; other providers ignore these headers. */
export function appIdentityHeaders(): Record<string, string> {
  return { 'HTTP-Referer': siteOrigin(), 'X-Title': 'Memento' }
}
