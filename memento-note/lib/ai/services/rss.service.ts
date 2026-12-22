/**
 * RSS/Atom Feed Service
 * Parses RSS and Atom feeds and returns structured article entries.
 * Used by the scraper pipeline to get individual article URLs from feeds.
 */

import Parser from 'rss-parser'
import { safeFetch } from '@/lib/ssrf-guard'

export interface FeedArticle {
  title: string
  link: string
  /** Entry id (RSS guid / Atom id) when the feed provides one. */
  guid?: string
  pubDate?: string
  contentSnippet?: string
  content?: string
  creator?: string
}

export interface ParsedFeed {
  title: string
  description?: string
  link?: string
  articles: FeedArticle[]
}

const FEED_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'application/rss+xml, application/xml, text/xml, application/atom+xml, text/html;q=0.9',
}
const MAX_FEED_BYTES = 5 * 1024 * 1024

const parser = new Parser()

/** Looks like an RSS/Atom document (rather than an HTML page). */
export function looksLikeFeed(body: string): boolean {
  const head = body.slice(0, 1000).trimStart().toLowerCase()
  return (
    head.startsWith('<?xml') ||
    head.startsWith('<rss') ||
    head.startsWith('<feed') ||
    head.includes('<rss') ||
    head.includes('<feed')
  )
}

const MAX_ARTICLES_PER_FEED = 8

class RssService {
  /**
   * Detect if a URL looks like an RSS/Atom feed
   */
  isFeedUrl(url: string): boolean {
    const feedPatterns = [
      '/feed',
      '/rss',
      '/atom',
      '/feed/',
      '/rss/',
      '.xml',
      '.rss',
      '.atom',
      '/feed/json',
    ]
    const lower = url.toLowerCase()
    return feedPatterns.some((p) => lower.includes(p))
  }

  /**
   * Try to parse a URL as an RSS/Atom feed.
   * Returns null if the URL is not a valid feed.
   */
  async parseFeed(feedUrl: string): Promise<ParsedFeed | null> {
    try {
      // Fetched through the SSRF guard: `parser.parseURL` would follow any host and redirect.
      const res = await safeFetch(feedUrl, { headers: FEED_HEADERS }, { timeoutMs: 15_000 })
      if (!res.ok) return null
      const body = await res.text()
      if (body.length > MAX_FEED_BYTES) return null
      return await this.parseFeedXml(body, feedUrl)
    } catch {
      // Not a valid feed or fetch failed
      return null
    }
  }

  /** Parses an already-fetched RSS/Atom document. */
  async parseFeedXml(xml: string, feedUrl: string): Promise<ParsedFeed | null> {
    try {
      const result = await parser.parseString(xml)
      return {
        title: result.title || feedUrl,
        description: result.description,
        link: result.link,
        articles: (result.items || [])
          .slice(0, MAX_ARTICLES_PER_FEED)
          .map((item) => ({
            title: item.title || 'Sans titre',
            link: item.link || '',
            guid: item.guid || item.id || undefined,
            pubDate: item.pubDate || item.isoDate,
            contentSnippet: (item.contentSnippet || '').substring(0, 500),
            content: item['content:encoded'] || item.content || '',
            creator: item.creator || item.dc?.creator,
          }))
          .filter((a) => a.link), // Only keep entries with a link
      }
    } catch {
      // Not a valid feed or fetch failed
      return null
    }
  }
}

export const rssService = new RssService()
