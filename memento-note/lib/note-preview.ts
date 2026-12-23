import type { Note } from '@/lib/types'
import { INLINE_TAG, withoutFormulas } from '@/lib/text/plain-text'

const MD_IMG = /!\[[^\]]*\]\(([^)\s]+)\)/g
const HTML_IMG = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi

/** SSR-safe HTML entity decode so excerpt text matches server and client. */
function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/(?:&#0*39;|&apos;)/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => {
      const n = Number(code)
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : `&#${code};`
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const n = parseInt(hex, 16)
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : `&#x${hex};`
    })
}

/**
 * Plain-text preview for list view (rich-text HTML tags and light markdown stripped).
 */
function stripMarkdownPreview(raw: string, maxLen = 180): string {
  if (!raw?.trim()) return ''
  const t = decodeHtmlEntities(
    withoutFormulas(raw)
      .replace(/<(?:br|\/p|\/h[1-6]|\/li|\/div|\/blockquote|\/pre)\b[^>]*>/gi, ' ')
      .replace(/<\/?[a-z][^>]*>/gi, ''),
  )
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[(.+?)]\([^)]+\)/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (t.length > maxLen) {
    return `${t.slice(0, maxLen).trim()}…`
  }
  return t
}

export function getNoteDisplayTitle(
  note: { title: string | null; content: string; type: string },
  untitled: string,
): string {
  const title = note.title?.trim()
  if (title) return title
  if (note.type === 'checklist') {
    const line = note.content?.split('\n').find((l) => l.trim())
    if (line) return stripMarkdownPreview(line, 80) || untitled
  }
  // First line or block only: a title, not the start of a paragraph run.
  const firstBlock = (note.content || '')
    .split(/<\/(?:p|h[1-6]|li|div|blockquote|pre)>|<br\s*\/?>|\n/i)
    .map((part) => stripMarkdownPreview(part, 80))
    .find(Boolean)
  return firstBlock || untitled
}

export function getNoteFeedImage(note: Note): string | null {
  const first = note.images?.[0]?.trim()
  if (first) return first

  const content = note.content || ''
  MD_IMG.lastIndex = 0
  const md = MD_IMG.exec(content)
  if (md?.[1]) return md[1]

  HTML_IMG.lastIndex = 0
  const html = HTML_IMG.exec(content)
  if (html?.[1]) return html[1]

  return null
}

/** Plain excerpt for collection cards (HTML + markdown noise stripped). */
export function getNotePlainExcerpt(note: Note, maxLen = 240): string {
  let raw = note.content || ''
  raw = raw.replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
  raw = withoutFormulas(raw)
    .replace(INLINE_TAG, '')
    .replace(/<[^>]+>/g, ' ')
  raw = decodeHtmlEntities(raw)
  // Text-drawn tables and rules (box-drawing characters, ASCII rows) read as noise in a preview.
  raw = raw.replace(/[\u2500-\u257F]+/g, ' ').replace(/(?:[|+=_-]\s*){4,}/g, ' ')
  return stripMarkdownPreview(raw, maxLen)
}

/**
 * Excerpt for a list row: the note's first real prose, without what the row already shows.
 * Drops tables (HTML and markdown), headings, code blocks, images, leading emoji / symbols,
 * and the title when the body starts by repeating it.
 */
export function getNoteListExcerpt(note: Note, title: string, maxLen = 220): string {
  let raw = note.content || ''
  raw = raw
    .replace(/<table\b[\s\S]*?<\/table>/gi, ' ')
    .replace(/<h[1-6]\b[\s\S]*?<\/h[1-6]>/gi, ' ')
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<img\b[^>]*>/gi, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*\|.*\|\s*$/gm, ' ')
    .replace(/^#{1,6}\s+.*$/gm, ' ')
  let text = getNotePlainExcerpt({ ...note, content: raw }, maxLen + title.length + 40)
  // Leading pictographs, bullets and punctuation ("🔒 Audit…", "— Objectif…").
  text = text.replace(/^[\p{Extended_Pictographic}\p{So}️‍\s•·—–\-:|*]+/u, '')
  // Body starting with the title: keep only what follows.
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[\s\p{P}]+/gu, ' ')
      .trim()
  const t = norm(title)
  if (t.length > 3) {
    const words = text.split(/\s+/)
    for (let n = Math.min(words.length, title.split(/\s+/).length + 2); n > 0; n--) {
      if (norm(words.slice(0, n).join(' ')) === t) {
        text = words
          .slice(n)
          .join(' ')
          .replace(/^[\s\p{P}]+/u, '')
        break
      }
    }
  }
  if (text.length > maxLen) text = `${text.slice(0, maxLen).trim()}…`
  return text
}

/** Adapts a miniature SVG (4:3 list viewBox) to fill a 16:10 card thumbnail. */
export function prepareNoteIllustrationForGrid(svg: string): string {
  return svg.replace(/<svg([^>]*)>/i, (_, attrs: string) => {
    let next = attrs.replace(/\s(width|height)=["'][^"']*["']/gi, '')
    if (/preserveAspectRatio=/i.test(next)) {
      next = next.replace(
        /preserveAspectRatio=["'][^"']*["']/i,
        'preserveAspectRatio="xMidYMid slice"',
      )
    } else {
      next += ' preserveAspectRatio="xMidYMid slice"'
    }
    return `<svg${next} width="100%" height="100%">`
  })
}
