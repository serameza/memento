import type { CheerioAPI } from 'cheerio'

export interface LegacySnapshotMeta {
  dek?: string
  epigraph?: string
  pullQuote?: string
  keyPoints?: string[]
  cover?: { src: string; alt: string }
}

function clean(text: string): string {
  return text.replace(/[ ​]/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Snapshots written by the previous renderer wrap the body in `.pub-tpl` and put the editorial layer
 * (summary, epigraph, pull quote, key points, hero image, gallery) around it as HTML. This pulls that
 * layer out as data and leaves only the body in the document, so the new renderer lays it out itself.
 * Documents without that wrapper are returned untouched.
 */
export function extractLegacySnapshot($: CheerioAPI): LegacySnapshotMeta | null {
  const $tpl = $('.pub-tpl').first()
  if (!$tpl.length) return null

  const meta: LegacySnapshotMeta = {}

  const $heroImg = $tpl.find('.pub-hero img').first()
  const heroSrc = $heroImg.attr('src')?.trim()
  if (heroSrc) meta.cover = { src: heroSrc, alt: ($heroImg.attr('alt') || '').trim() }

  const dek = clean(
    $tpl
      .find('.pub-rewrite-summary, .pub-magazine-dek, .pub-brief-lead, .pub-essay-summary')
      .first()
      .text(),
  )
  if (dek) meta.dek = dek
  const epigraph = clean($tpl.find('.pub-epigraph').first().text())
  if (epigraph) meta.epigraph = epigraph
  const pull = clean($tpl.find('blockquote.pub-pull-quote').first().text())
  if (pull) meta.pullQuote = pull
  const points = $tpl
    .find('.pub-key-points li')
    .toArray()
    .map((li) => clean($(li).text()))
    .filter(Boolean)
  if (points.length) meta.keyPoints = points

  const gallerySrcs = $tpl
    .find('.pub-gallery img')
    .toArray()
    .map((img) => $(img).attr('src')?.trim() || '')
    .filter(Boolean)

  const $body = $tpl.find('.pub-body-source, .pub-rewrite-body').first()
  let bodyHtml: string
  if ($body.length) {
    bodyHtml = $body.html() || ''
  } else {
    $tpl
      .find(
        '.pub-hero, .pub-gallery, .pub-rewrite-summary, .pub-magazine-dek, .pub-brief-lead, .pub-essay-summary, .pub-epigraph, .pub-pull-quote, .pub-key-points',
      )
      .remove()
    bodyHtml = $tpl.html() || ''
  }

  // The previous renderer repeated gallery pictures in the body: only keep those the body does not have.
  const missing = gallerySrcs.filter((src) => !bodyHtml.includes(src) && src !== meta.cover?.src)
  const extra = missing
    .map((src) => `<p><img src="${src.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" alt=""></p>`)
    .join('')

  $tpl.replaceWith(`${bodyHtml}${extra}`)
  return meta
}
