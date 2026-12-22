import type { Metadata } from 'next'
import { absoluteUrl } from '@/lib/seo/site'
import type { ArticleData } from '@/lib/publish/article-types'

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

function articleCanonicalUrl(slug: string, path?: string): string {
  return absoluteUrl(path ?? `/p/${encodeURIComponent(slug)}`)
}

function absoluteImage(src: string | undefined): string | undefined {
  if (!src) return undefined
  try {
    return new URL(src, absoluteUrl('/')).toString()
  } catch {
    return undefined
  }
}

export function buildArticleMetadata(data: ArticleData): Metadata {
  const url = articleCanonicalUrl(data.slug, data.canonicalPath)
  const image = absoluteImage(data.socialImage)
  const title = data.seoTitle || data.title
  const description = data.seoDescription || data.description || undefined
  return {
    title: data.seoTitle
      ? { absolute: data.seoTitle }
      : `${data.title} — ${data.site?.name ?? 'Memento'}`,
    description,
    alternates: { canonical: url },
    robots: data.indexable ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: {
      type: 'article',
      title,
      description,
      url,
      siteName: data.site?.name ?? 'Memento',
      locale: OG_LOCALE[data.lang],
      publishedTime: data.publishedAt?.toISOString(),
      modifiedTime: data.updatedAt?.toISOString(),
      authors: data.author ? [data.author.name] : undefined,
      images: image ? [{ url: image }] : undefined,
    },
    twitter: {
      // a large card without a picture is an empty grey box: fall back to the compact card then
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      images: image ? [image] : undefined,
    },
  }
}

/** schema.org Article, as a JSON string safe to embed in a <script> tag. */
export function buildArticleJsonLd(data: ArticleData): string {
  const image = absoluteImage(data.socialImage)
  const json = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: data.title.slice(0, 110),
    ...(data.seoDescription || data.description
      ? { description: data.seoDescription || data.description }
      : {}),
    ...(image ? { image: [image] } : {}),
    ...(data.publishedAt ? { datePublished: data.publishedAt.toISOString() } : {}),
    dateModified: (data.updatedAt ?? data.publishedAt)?.toISOString(),
    ...(data.author ? { author: { '@type': 'Person', name: data.author.name } } : {}),
    publisher: { '@type': 'Organization', name: 'Memento', url: absoluteUrl('/') },
    inLanguage: data.lang,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleCanonicalUrl(data.slug, data.canonicalPath),
    },
  }
  return JSON.stringify(json)
    .replace(/</g, '\\u003c')
    .replace(new RegExp('\\u2028', 'g'), '\\u2028')
    .replace(new RegExp('\\u2029', 'g'), '\\u2029')
}
