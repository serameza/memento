import { load } from 'cheerio'
import { isAllowedImageSrc } from '@/lib/publish/process-note-html'
import { isMeaningfulAlt } from '@/lib/publish/transform-editor-blocks'

export interface NoteImage {
  src: string
  alt: string
}

/** The pictures of a note's content that a public page can show (cover candidates), in reading order, without duplicates. */
export function extractNoteImages(html: string | null | undefined): NoteImage[] {
  if (!html) return []
  const $ = load(html, null, false)
  const seen = new Set<string>()
  const out: NoteImage[] = []
  $('img').each((_, el) => {
    const src = ($(el).attr('src') || '').trim()
    if (!src || seen.has(src) || !isAllowedImageSrc(src)) return
    seen.add(src)
    const alt = ($(el).attr('alt') || '').trim()
    out.push({ src, alt: isMeaningfulAlt(alt) ? alt : '' })
  })
  return out
}
