/**
 * Note → source text for AI prompts.
 *
 * Notes are stored as TipTap HTML (or Markdown for older notes). Flattening them to one line of
 * plain text loses everything a model needs to understand the note: headings, lists, tables,
 * formulas and images. This module turns a note into compact Markdown that keeps that structure,
 * replaces images with numbered placeholders, and trims long notes section by section.
 */
import TurndownService from 'turndown'
import { tables, taskListItems, strikethrough } from 'turndown-plugin-gfm'
import { looksLikeHtml, stripClipFooterFromHtml } from '@/lib/text/plain-text'

export interface SourceImage {
  /** 1-based number used in the `[Image n: …]` placeholder */
  index: number
  url: string
  alt: string
}

export interface NoteSource {
  /** Markdown with `$…$` / `$$…$$` math and `[Image n: alt]` placeholders */
  text: string
  images: SourceImage[]
  wordCount: number
  truncated: boolean
}

let turndown: TurndownService | null = null

function getTurndown(): TurndownService {
  if (turndown) return turndown
  const td = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '_',
    strongDelimiter: '**',
  })
  td.use([tables, taskListItems, strikethrough])
  td.addRule('image', {
    filter: 'img',
    replacement: (_content, node) => {
      const el = node as HTMLElement
      const src = el.getAttribute('src') || ''
      return src ? `\n\n![${(el.getAttribute('alt') || '').replace(/[[\]]/g, '')}](${src})\n\n` : ''
    },
  })
  // Embedded blocks that only make sense inside the app carry no text worth sending.
  td.remove(['script', 'style', 'iframe', 'video', 'audio', 'button'])
  turndown = td
  return td
}

const IMAGE_MD_RE = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g

function decodeAttr(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/**
 * TipTap math nodes are empty elements carrying `data-latex`; turndown drops empty nodes before
 * any rule runs, so they are turned into text first.
 */
function inlineMathAsText(html: string): string {
  return html
    .replace(/<div[^>]*data-type="math-equation"[^>]*>[\s\S]*?<\/div>/gi, (tag) => {
      const latex = decodeAttr(tag.match(/data-latex="([^"]*)"/i)?.[1] ?? '').trim()
      return latex ? `<p>$$${latex.replace(/</g, '&lt;')}$$</p>` : ''
    })
    .replace(/<span[^>]*data-type="inline-math"[^>]*>[\s\S]*?<\/span>/gi, (tag) => {
      const latex = decodeAttr(tag.match(/data-latex="([^"]*)"/i)?.[1] ?? '').trim()
      return latex ? `<span>$${latex.replace(/</g, '&lt;')}$</span>` : ''
    })
}

function countWords(text: string): number {
  return text
    .replace(/\[Image \d+:[^\]]*\]/g, ' ')
    .replace(/[#>*_`|$\\-]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length
}

/** Replace Markdown images with numbered placeholders, collecting their URLs. */
function extractImages(markdown: string, images: SourceImage[]): string {
  return markdown.replace(IMAGE_MD_RE, (_m, alt: string, url: string) => {
    if (/^data:/i.test(url)) return alt ? `[Image: ${alt}]` : ''
    const existing = images.find((img) => img.url === url)
    const index = existing ? existing.index : images.length + 1
    if (!existing) images.push({ index, url, alt: alt.trim() })
    return `[Image ${index}${alt.trim() ? `: ${alt.trim()}` : ''}]`
  })
}

/**
 * Shorten a long note without cutting it blindly: keep every heading, then give each section
 * a share of the budget proportional to its length (beginning of each section first).
 */
function trimBySections(markdown: string, maxChars: number): string {
  if (markdown.length <= maxChars) return markdown
  const sections = markdown.split(/\n(?=#{1,6}\s)/)
  if (sections.length < 2) {
    const head = Math.floor(maxChars * 0.75)
    return `${markdown.slice(0, head).trim()}\n\n[…]\n\n${markdown.slice(-(maxChars - head - 10)).trim()}`
  }
  const total = sections.reduce((sum, s) => sum + s.length, 0)
  return sections
    .map((section) => {
      const budget = Math.max(200, Math.floor((section.length / total) * maxChars))
      if (section.length <= budget) return section.trim()
      const cut = section.slice(0, budget)
      const lastBreak = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '))
      return `${(lastBreak > budget * 0.5 ? cut.slice(0, lastBreak + 1) : cut).trim()} […]`
    })
    .join('\n\n')
}

/**
 * Convert one note's content to structured Markdown for a prompt.
 * Passing the same `images` array to several calls gives the notes one shared image numbering.
 */
export function noteToSource(
  content: string,
  opts: { maxChars?: number; images?: SourceImage[] } = {},
): NoteSource {
  const images = opts.images ?? []
  const maxChars = opts.maxChars ?? 14_000
  const raw = content || ''
  let markdown: string
  if (looksLikeHtml(raw)) {
    try {
      markdown = getTurndown()
        .turndown(inlineMathAsText(stripClipFooterFromHtml(raw)))
        // turndown escapes Markdown characters: that corrupts LaTeX and only adds noise for a model
        .replace(/\\([\\_*[\]`#+\-.!>~|=])/g, '$1')
    } catch {
      markdown = raw.replace(/<[^>]+>/g, ' ')
    }
  } else {
    markdown = raw
  }
  markdown = extractImages(markdown, images)
    .replace(/ /g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^(\s*)-\s{2,}/gm, '$1- ')
    .trim()
  const trimmed = trimBySections(markdown, maxChars)
  return {
    text: trimmed,
    images,
    wordCount: countWords(markdown),
    truncated: trimmed.length < markdown.length,
  }
}

/** Several notes (a notebook) in one source, each under its own `#` heading. */
export function notesToSource(
  notes: Array<{ title: string | null; content: string | null }>,
  opts: { maxChars?: number; untitled?: string } = {},
): NoteSource {
  const maxChars = opts.maxChars ?? 24_000
  const images: SourceImage[] = []
  const perNote = Math.max(1_500, Math.floor(maxChars / Math.max(1, notes.length)))
  let wordCount = 0
  let truncated = false
  const parts = notes.map((note) => {
    const source = noteToSource(note.content || '', { maxChars: perNote, images })
    wordCount += source.wordCount
    truncated ||= source.truncated
    // Demote the note's own headings so the note title stays the top level.
    const body = source.text.replace(/^(#{1,5})\s/gm, '#$1 ')
    return `# ${note.title?.trim() || opts.untitled || 'Note'}\n\n${body}`
  })
  return { text: parts.join('\n\n'), images, wordCount, truncated }
}
