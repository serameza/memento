import { load } from 'cheerio'
import { sanitizePublishedHtml } from '@/lib/sanitize-content'
import { convertMathDelimiters, renderMathNodes } from '@/lib/publish/math'
import { transformEditorBlocksOn } from '@/lib/publish/transform-editor-blocks'

/**
 * Prepares a note's HTML for public display: KaTeX, editor blocks → article blocks, then DOMPurify.
 * Idempotent: an already processed snapshot goes through unchanged.
 */
export function processNoteHtmlForPublish(html: string): string {
  if (!html?.trim()) return ''
  const $ = load(convertMathDelimiters(html), null, false)
  renderMathNodes($)
  transformEditorBlocksOn($)
  return sanitizePublishedHtml($.html())
}

export function extractPublishImageUrls(html: string): string[] {
  if (!html) return []
  const urls = new Set<string>()
  for (const match of html.matchAll(/<img[^>]+src=["']([^"'>]+)["']/gi)) {
    const src = match[1]?.trim()
    if (src && isAllowedImageSrc(src)) urls.add(src)
  }
  return Array.from(urls)
}

export function isAllowedImageSrc(src: string): boolean {
  const t = src.trim()
  return (
    t.startsWith('/uploads/') ||
    t.startsWith('https://') ||
    t.startsWith('http://') ||
    t.startsWith('/api/')
  )
}
