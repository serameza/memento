import type { Metadata } from 'next'
import { absoluteUrl } from '@/lib/seo/site'
import { sitePath, type SiteData } from '@/lib/publish/site-data'

const OG_LOCALE: Record<string, string> = {
  en: 'en_US',
  fr: 'fr_FR',
  de: 'de_DE',
  es: 'es_ES',
  it: 'it_IT',
  pt: 'pt_PT',
  nl: 'nl_NL',
  pl: 'pl_PL',
  ru: 'ru_RU',
  ar: 'ar_AR',
  fa: 'fa_IR',
  hi: 'hi_IN',
  ja: 'ja_JP',
  ko: 'ko_KR',
  zh: 'zh_CN',
}

function siteCanonicalUrl(slug: string): string {
  return absoluteUrl(sitePath(slug))
}

/** The description of a site: the owner's text, else the beginning of its first note. */
function siteDescription(site: SiteData): string | undefined {
  return site.description || site.entries[0]?.excerpt || undefined
}

function firstImage(site: SiteData): string | undefined {
  for (const entry of site.entries) {
    const m = entry.content.match(/<img[^>]+src=["']([^"']+)["']/i)
    if (m?.[1]) {
      try {
        return new URL(m[1].replace(/&amp;/g, '&'), absoluteUrl('/')).toString()
      } catch {
        return undefined
      }
    }
  }
  return undefined
}

export const SITE_NOT_FOUND_METADATA: Metadata = {
  title: '404 — Memento',
  robots: { index: false, follow: false },
}

/** Home page metadata. Pages are noindex unless the owner ticked « visible in search engines ». */
export function buildSiteMetadata(site: SiteData): Metadata {
  const url = siteCanonicalUrl(site.slug)
  const description = siteDescription(site)
  const image = firstImage(site)
  return {
    title: `${site.name} — Memento`,
    description,
    alternates: { canonical: url },
    robots: site.indexable ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: {
      type: 'website',
      title: site.name,
      description,
      url,
      siteName: 'Memento',
      locale: OG_LOCALE[site.lang],
      images: image ? [{ url: image }] : undefined,
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title: site.name,
      description,
      images: image ? [image] : undefined,
    },
  }
}

function safeJson(json: unknown): string {
  return JSON.stringify(json)
    .replace(/</g, '\\u003c')
    .replace(new RegExp('\\u2028', 'g'), '\\u2028')
    .replace(new RegExp('\\u2029', 'g'), '\\u2029')
}

/** schema.org CollectionPage for the home of a site. */
export function buildSiteJsonLd(site: SiteData): string {
  const description = siteDescription(site)
  return safeJson({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: site.name,
    ...(description ? { description } : {}),
    inLanguage: site.lang,
    ...(site.author ? { author: { '@type': 'Person', name: site.author.name } } : {}),
    publisher: { '@type': 'Organization', name: 'Memento', url: absoluteUrl('/') },
    url: siteCanonicalUrl(site.slug),
  })
}
