/** Public address of this server, without a trailing slash (`NEXTAUTH_URL`). */
export function siteOrigin(): string {
  return (process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/+$/, '')
}

export function absoluteUrl(path: string): string {
  return path === '/' ? siteOrigin() : `${siteOrigin()}${path}`
}

/** The only pages a search engine may read: published notes and notebook sites. */
export const PUBLISHED_PATHS = ['/p/', '/c/']
