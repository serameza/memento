import { load } from 'cheerio'

/** Plain text of a piece of HTML: block boundaries become spaces, math/markup noise is dropped. */
export function htmlToPlainText(html: string): string {
  if (!html) return ''
  const $ = load(html, null, false)
  $(
    'script, style, template, noscript, .katex, math, annotation, .article-anchor, .link-preview-searchable, [aria-hidden="true"]',
  ).remove()
  $(
    'p, li, h1, h2, h3, h4, h5, h6, div, br, tr, td, th, figcaption, blockquote, pre, summary, aside, figure, section, dt, dd',
  ).each((_, el) => {
    $(el).append(' ').prepend(' ')
  })
  return $.root().text().replace(/[ ​]/g, ' ').replace(/\s+/g, ' ').trim()
}

const CJK_CHAR = /[぀-ヿ㐀-䶿一-鿿가-힯ｦ-ﾟ]/gu

/** ~220 words per minute; CJK text has no spaces, counted per character (~450/min). */
export function estimateReadingMinutes(plainText: string): number {
  if (!plainText) return 1
  const cjk = plainText.match(CJK_CHAR)?.length ?? 0
  const rest = cjk ? plainText.replace(CJK_CHAR, ' ') : plainText
  const words = rest.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’_-]*/gu)?.length ?? 0
  return Math.max(1, Math.ceil(words / 220 + cjk / 450))
}

/** Clean excerpt (no markup, no LaTeX, no nbsp) cut at a word boundary. */
export function makeExcerpt(plainText: string, max = 155): string {
  const text = plainText.replace(/\s+/g, ' ').trim()
  const chars = Array.from(text)
  if (chars.length <= max) return text
  let cut = chars.slice(0, max - 1).join('')
  const lastSpace = cut.lastIndexOf(' ')
  if (lastSpace > max * 0.6) cut = cut.slice(0, lastSpace)
  return `${cut.replace(/[\s,;:.\-–—]+$/u, '')}…`
}

/** Text of the first paragraphs of the body — better meta description than the heading soup. */
export function leadText(html: string, minChars = 90): string {
  const $ = load(html, null, false)
  $('.katex, math, annotation, .article-anchor').remove()
  const parts: string[] = []
  let total = 0
  $('p').each((_, el) => {
    if ($(el).closest('aside, details, blockquote, figure, .article-callout, table').length) return
    const t = $(el).text().replace(/[ ​]/g, ' ').replace(/\s+/g, ' ').trim()
    if (!t) return
    parts.push(t)
    total += t.length
    if (total >= minChars) return false
  })
  return parts.join(' ')
}

/**
 * French typography: the space before « : ; ! ? » and inside « » guillemets becomes non-breaking,
 * so a colon or a closing guillemet never starts a line (« Mémoire de travail : pourquoi… »).
 */
export function frenchSpacing(text: string): string {
  return text
    .replace(/(\p{L})'(?=\p{L})/gu, '$1\u2019')
    .replace(/[   ]+([:])/g, ' $1')
    .replace(/[   ]+([;!?»])/g, ' $1')
    .replace(/«[   ]+/g, '« ')
}

/** frenchSpacing applied to the text of an HTML fragment (not to tags, code or formulas). */
export function frenchSpacingHtml(html: string): string {
  return html
    .split(
      /(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<annotation[\s\S]*?<\/annotation>|<style[\s\S]*?<\/style>|<[^>]+>)/g,
    )
    .map((part, i) => (i % 2 === 1 ? part : frenchSpacing(part)))
    .join('')
}
