import type { AIProvider } from '@/lib/ai/types'
import { noteToSource } from '@/lib/ai/note-source'
import {
  finalizeInteractivePage,
  validateInteractivePage,
  type PageSpecV1,
  type PageValidationIssue,
} from '@/lib/interactive-page'
import { normalizeInteractivePageCandidate } from '@/lib/interactive-page/normalize'

/**
 * Deterministic, LLM-free conversion of a note into a page, used only when a page is published
 * without the preview flow (API call without a pageSpec).
 *
 * It is a faithful conversion: the note's own headings become sections, its paragraphs, lists,
 * tables and formulas become blocks. Nothing is written that the note does not say.
 */

const MAX_SECTIONS = 6

function slugId(title: string): string {
  const s = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return s ? `page.${s}` : 'page.generated'
}

function firstSentence(text: string, max = 90): string {
  const s = text.split(/(?<=[.!?。])\s/)[0]?.trim() || text.trim()
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s
}

function cleanMd(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[Image \d+:[^\]]*\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

type Piece = Record<string, unknown>

/** Body markdown → blocks: $$formulas$$ and tables become their own blocks, the rest stays prose. */
function bodyToBlocks(body: string): Piece[] {
  const blocks: Piece[] = []
  const lines = body.split('\n')
  let prose: string[] = []
  const flush = () => {
    const md = cleanMd(prose.join('\n'))
    if (md) blocks.push({ type: 'prose', md })
    prose = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const display = line.match(/^\s*\$\$(.+?)\$\$\s*$/)
    if (display) {
      flush()
      blocks.push({ type: 'formula', tex: display[1]!.trim() })
      continue
    }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? '')) {
      flush()
      const cells = (l: string) =>
        l
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim())
      const columns = cells(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]!)) {
        rows.push(cells(lines[i]!))
        i++
      }
      i--
      if (columns.every(Boolean) && rows.length) blocks.push({ type: 'table', columns, rows })
      continue
    }
    prose.push(line)
  }
  flush()
  return blocks
}

function buildPageFromNote(content: string, lang: string, title?: string): Record<string, unknown> {
  const md = noteToSource(content, { maxChars: 40_000 }).text
  const lines = md.split('\n')

  type Chunk = { title: string | null; body: string[] }
  const chunks: Chunk[] = [{ title: null, body: [] }]
  let h1: string | null = null
  for (const line of lines) {
    const h = line.match(/^(#{1,3})\s+(.+?)\s*#*$/)
    if (h) {
      if (h[1] === '#' && !h1 && chunks.length === 1 && chunks[0]!.body.join('').trim() === '') {
        h1 = h[2]!.trim()
        continue
      }
      chunks.push({ title: h[2]!.trim(), body: [] })
    } else {
      chunks[chunks.length - 1]!.body.push(line)
    }
  }

  const intro = chunks[0]!.title === null ? cleanMd(chunks[0]!.body.join('\n')) : ''
  const titled = chunks.filter((c) => c.title !== null)
  const pageTitle = title?.trim() || h1 || firstSentence(intro || cleanMd(md))

  let sections: { id: string; title: string; blocks: Piece[] }[] = titled
    .map((c, i) => ({ id: `s${i + 1}`, title: c.title!, blocks: bodyToBlocks(c.body.join('\n')) }))
    .filter((s) => s.blocks.length > 0)

  // No headings: the whole note is one section
  if (sections.length === 0) {
    const blocks = bodyToBlocks(cleanMd(md))
    if (blocks.length) sections = [{ id: 's1', title: pageTitle, blocks }]
  }
  if (sections.length > MAX_SECTIONS) {
    const head = sections.slice(0, MAX_SECTIONS - 1)
    const tail = sections.slice(MAX_SECTIONS - 1)
    // merged sections keep their headings inside the prose (nothing dropped)
    head.push({
      id: `s${MAX_SECTIONS}`,
      title: tail[0]!.title,
      blocks: tail.flatMap((s, i) =>
        i === 0 ? s.blocks : [{ type: 'prose', md: `**${s.title}**` }, ...s.blocks],
      ),
    })
    sections = head
  }

  const leadParagraph = intro && sections.length > 0 ? intro.split(/\n{2,}/)[0]! : ''
  return {
    schemaVersion: 1,
    id: slugId(pageTitle),
    lang,
    hero: { title: pageTitle },
    ...(leadParagraph ? { overview: { lead: leadParagraph, cards: [] } } : {}),
    sections,
  }
}

type GenerateInteractivePageInput = {
  content: string
  lang?: string
  title?: string
  /** Kept for API compatibility — the conversion does not call a model. */
  provider?: AIProvider
}

type GenerateInteractivePageResult =
  | { ok: true; page: PageSpecV1; attempts: number }
  | {
      ok: false
      issues?: PageValidationIssue[]
      error?: string
      reason?: string
      raw?: string
      attempts: number
    }

export async function generateInteractivePageFromContent(
  input: GenerateInteractivePageInput,
): Promise<GenerateInteractivePageResult> {
  const lang = input.lang || 'en'
  const plain = noteToSource(input.content, { maxChars: 40_000 }).text
  if (plain.split(/\s+/).filter(Boolean).length < 30) {
    return {
      ok: false,
      error: 'unsuitable_content',
      reason: 'The note is too short for an interactive page',
      attempts: 0,
    }
  }

  const normalized = normalizeInteractivePageCandidate(
    buildPageFromNote(input.content, lang, input.title),
    lang,
    { fallbackTitle: input.title },
  )
  if (!normalized) {
    return {
      ok: false,
      error: 'normalize_failed',
      reason: 'The page could not be built from this note',
      attempts: 1,
    }
  }

  const result = validateInteractivePage(normalized)
  if (!result.ok) {
    return {
      ok: false,
      issues: result.issues,
      error: 'validation_failed',
      reason: result.issues[0]
        ? `${result.issues[0].path}: ${result.issues[0].message}`
        : 'Page invalide',
      attempts: 1,
    }
  }
  return { ok: true, page: finalizeInteractivePage(result.page).page, attempts: 1 }
}
