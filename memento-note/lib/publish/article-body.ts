import { load, type CheerioAPI } from 'cheerio'
import { sanitizePublishedHtml } from '@/lib/sanitize-content'
import { convertMathDelimiters, renderMathNodes } from '@/lib/publish/math'
import {
  fillEmptyToggleSummaries,
  isMeaningfulAlt,
  transformEditorBlocksOn,
} from '@/lib/publish/transform-editor-blocks'
import { extractLegacySnapshot, type LegacySnapshotMeta } from '@/lib/publish/legacy-snapshot'
import { htmlToPlainText } from '@/lib/publish/article-text'
import { isAllowedImageSrc } from '@/lib/publish/process-note-html'

export interface TocItem {
  id: string
  text: string
  level: 2 | 3
}

interface PreparedArticleBody extends LegacySnapshotMeta {
  html: string
  toc: TocItem[]
  plainText: string
}

interface PrepareArticleOptions {
  /** Used to drop a first heading that merely repeats the title. */
  title?: string
  /** Text for toggles that have no title of their own (filled later with fillToggleLabel when the language is known). */
  detailsLabel?: string
  /** Lift a leading picture out of the body so the layout can show it as the cover. Default true. */
  promoteCover?: boolean
  /**
   * Cover choice. 'auto' (default): the leading picture of the note, when it stands alone. 'none': no cover,
   * every picture stays in the body. A URL: that picture is the cover (and leaves the body if it is there).
   */
  cover?: 'auto' | 'none' | string
}

/** Unicode-safe slug: keeps letters/digits of every script, drops ZWNJ/ZWJ, never empty. */
export function slugifyHeading(text: string): string {
  const slug = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‌‍‎‏]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')
  return slug || 'section'
}

function normalizeForCompare(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

function assignHeadingIds($: CheerioAPI): TocItem[] {
  const used = new Set<string>()
  // ids already present on non-heading elements must not be reused
  $('[id]').each((_, el) => {
    if (!/^h[1-6]$/i.test((el as { name?: string }).name || '')) used.add($(el).attr('id') || '')
  })
  const toc: TocItem[] = []
  $('h2, h3, h4').each((_, el) => {
    const $h = $(el)
    $h.find('.article-anchor').remove()
    const text = $h.text().replace(/[ ​]/g, ' ').replace(/\s+/g, ' ').trim()
    if (!text) {
      $h.removeAttr('id')
      return
    }
    const base = slugifyHeading(text)
    let id = base
    let n = 2
    while (used.has(id)) id = `${base}-${n++}`
    used.add(id)
    $h.attr('id', id)
    $h.append(`<a class="article-anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>`)
    const level = el.tagName.toLowerCase()
    // headings inside folded or boxed content cannot be scrolled to reliably
    if (
      (level === 'h2' || level === 'h3') &&
      !$h.closest('details, aside, .article-columns, blockquote').length
    ) {
      toc.push({ id, text, level: level === 'h2' ? 2 : 3 })
    }
  })
  return toc
}

function extractCover($: CheerioAPI): { src: string; alt: string } | undefined {
  const $first = $.root()
    .children()
    .filter((_, el) => {
      const $el = $(el)
      return !!($el.text().trim() || $el.find('img').length || $el.is('img'))
    })
    .first()
  if (!$first.length) return undefined
  if (!$first.is('img, figure, p, a')) return undefined
  const $img = $first.is('img') ? $first : $first.find('img').first()
  if (!$img.length) return undefined
  // the first block must be the picture alone
  const textLeft = $first.clone().find('figcaption').remove().end().text().trim()
  if (textLeft || $first.find('img').length !== 1) return undefined
  const src = ($img.attr('src') || '').trim()
  if (!isAllowedImageSrc(src)) return undefined
  const alt = ($img.attr('alt') || '').trim()
  $first.remove()
  return { src, alt: isMeaningfulAlt(alt) ? alt : '' }
}

function removeFirstImageWithSrc($: CheerioAPI, src: string): void {
  const $img = $('img')
    .filter((_, el) => ($(el).attr('src') || '').trim() === src)
    .first()
  if (!$img.length) return
  const $fig = $img.closest('figure.article-figure')
  const $target = $fig.length ? $fig : $img
  const $parent = $target.parent()
  $target.remove()
  // a paragraph that only held the picture would leave an empty block behind
  if (
    $parent.length &&
    $parent.is('p') &&
    !$parent.text().trim() &&
    !$parent.find('img, figure').length
  )
    $parent.remove()
}

/** The chosen picture as a cover: taken from the body when it is there (and removed from it), else from the URL alone. */
function pickCover($: CheerioAPI, src: string): { src: string; alt: string } | undefined {
  if (!isAllowedImageSrc(src)) return undefined
  const $img = $('img')
    .filter((_, el) => ($(el).attr('src') || '').trim() === src)
    .first()
  const alt = ($img.attr('alt') || '').trim()
  if ($img.length) removeFirstImageWithSrc($, src)
  return { src, alt: isMeaningfulAlt(alt) ? alt : '' }
}

/**
 * Raw note HTML, or a legacy published snapshot → everything the article layout needs:
 * clean body HTML, table of contents with anchor ids, plain text, cover and editorial layer.
 * Runs the whole pipeline ONCE: math → blocks → DOMPurify → headings/cover.
 */
export function prepareArticleBody(
  rawHtml: string,
  options: PrepareArticleOptions = {},
): PreparedArticleBody {
  const empty: PreparedArticleBody = { html: '', toc: [], plainText: '' }
  if (!rawHtml?.trim()) return empty

  // 1. legacy wrapper → data
  let $ = load(convertMathDelimiters(rawHtml), null, false)
  const legacy = extractLegacySnapshot($)

  // 2. math, blocks
  renderMathNodes($)
  transformEditorBlocksOn($)

  // 3. one sanitisation pass — never weakened, everything after it only adds ids and our own markup
  $ = load(sanitizePublishedHtml($.html()), null, false)

  // 4. layout-level adjustments
  $('h1').each((_, el) => {
    ;(el as { name: string }).name = 'h2'
  })
  const $firstBlock = $.root().children().first()
  if (
    options.title &&
    $firstBlock.is('h2') &&
    normalizeForCompare($firstBlock.text()) === normalizeForCompare(options.title)
  ) {
    $firstBlock.remove()
  }

  const coverChoice = options.cover?.trim() || 'auto'
  let cover = legacy?.cover
  if (coverChoice === 'none') {
    cover = undefined
  } else if (coverChoice !== 'auto') {
    cover = pickCover($, coverChoice)
  } else if (cover) {
    removeFirstImageWithSrc($, cover.src)
  } else if (options.promoteCover !== false) {
    cover = extractCover($)
  }

  if (options.detailsLabel) fillEmptyToggleSummaries($, options.detailsLabel)
  const toc = assignHeadingIds($)

  const html = $.html().trim()
  return {
    ...(legacy ?? {}),
    cover,
    html,
    toc,
    plainText: htmlToPlainText(html),
  }
}

/** Places the pull quote between two blocks, around 40 % of the way through a long article. */
export function injectPullQuote(bodyHtml: string, pullQuote: string): string {
  const text = pullQuote.trim()
  if (!text || !bodyHtml) return bodyHtml
  const $ = load(bodyHtml, null, false)
  const blocks = $.root().children().toArray()
  if (blocks.length < 7) return bodyHtml
  let index = Math.floor(blocks.length * 0.4)
  while (
    index < blocks.length - 2 &&
    /^h[1-6]$/i.test((blocks[index] as { name?: string }).name || '')
  )
    index++
  const $aside = $('<aside class="article-pullquote"></aside>').append($('<p></p>').text(text))
  $(blocks[index]).after($aside)
  return $.html()
}

const EMPTY_SUMMARY = '<summary class="article-toggle-summary"></summary>'

/** Gives toggles with no title of their own a (translated) label. */
export function fillToggleLabel(bodyHtml: string, label: string): string {
  if (!bodyHtml.includes(EMPTY_SUMMARY)) return bodyHtml
  const safe = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return bodyHtml
    .split(EMPTY_SUMMARY)
    .join(`<summary class="article-toggle-summary">${safe}</summary>`)
}
