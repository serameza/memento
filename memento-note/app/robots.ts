import type { MetadataRoute } from 'next'
import { PUBLISHED_PATHS, siteOrigin } from '@/lib/seo/site'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: PUBLISHED_PATHS, disallow: '/' },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  }
}
