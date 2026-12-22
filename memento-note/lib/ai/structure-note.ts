/**
 * « Structurer la note »: the model reorganises the note with the editor's own blocks
 * (headings, lists, to-do lists, tables, callouts, columns, collapsible sections, outline,
 * equations) WITHOUT rewriting it. « Améliorer » is the opposite: it rewrites the sentences and
 * keeps the layout.
 *
 * The model writes Markdown plus a few directives (simpler and sturdier for a model than the
 * editor's HTML); this module turns that into the HTML the editor's extensions parse.
 */
import { markdownToNoteHtml, escapeHtml } from '@/lib/ai/markdown-to-note-html'
import type { SourceImage } from '@/lib/ai/note-source'

export const STRUCTURE_LAYOUTS = [
  'auto',
  'sheet',
  'meeting',
  'course',
  'procedure',
  'compare',
] as const
export type StructureLayout = (typeof STRUCTURE_LAYOUTS)[number]

const LAYOUT_BRIEF: Record<StructureLayout, string> = {
  auto: `Choose the layout that fits the content best (summary sheet, meeting minutes, course, procedure, comparison or a simple sectioned document). Use only the blocks the content calls for.`,
  sheet: `Summary sheet. Start with a :::callout tip block titled with the key takeaways: three to five bullets restating the most important points of the note (restating, not adding). Then clear ## sections; enumerations as lists; figures and comparisons as tables; definitions or important remarks in :::callout info; key figures ==highlighted==.`,
  meeting: `Meeting minutes. Sections in this order when the content exists: context and participants, points discussed (one ### per topic, what participants said in their own words as > quotes when the note reports them), decisions (inside a :::callout success), actions as a to-do list "- [ ] action — owner — deadline" with only the owners and deadlines the note gives, open questions. Skip a section when the note has nothing for it.`,
  course: `Course or revision sheet. ## per main notion, ### for sub-notions. Definitions in :::callout info, formulas as $$…$$ equation blocks, examples under a short "Example" label, pitfalls and common mistakes in :::callout warning, reference sentences or citations as > quotes, and a final :::callout tip "To remember" with the key points restated.`,
  procedure: `Procedure or how-to. A :::callout info with prerequisites if the note mentions any, then the steps as a numbered list (or one ### per step when steps are long), commands in code blocks, warnings in :::callout warning, and a final to-do list of checks if the note describes verifications.`,
  compare: `Comparison. A table that compares the options on the criteria found in the note (one row per criterion or per option, whichever reads better), pros and cons side by side in :::columns, and the conclusion or recommendation the note gives in a :::callout success.`,
}

/** Prompt for the model. `language` is the English name of the note's language when known. */
export function buildStructurePrompt(opts: { layout: StructureLayout; toc: boolean }): string {
  return `You restructure a note inside a note-taking app. You change its LAYOUT, not its WORDING.

WHAT YOU MAY DO
- Add short headings (## and ###) that name the parts of the note, in the note's language.
- Reorder paragraphs so related content sits together; split long paragraphs; turn enumerations into bullet or numbered lists, tasks into to-do lists, tabular data into tables.
- Put existing sentences into the blocks below. Short labels and the "key points" bullets of a callout may restate what the note says.

WHAT YOU MUST NOT DO
- Rewrite, paraphrase, shorten or "improve" the sentences: keep the author's words. Do not add facts, opinions, advice, examples or a conclusion that the note does not contain. Do not translate. Do not drop any information.
- Keep every [Image n…] placeholder on its own line, near the text it belongs to. Keep links, code, numbers and $…$ / $$…$$ formulas exactly.

BLOCKS YOU CAN USE (Markdown + directives, each directive line on its own):
- Headings ## and ###, lists, numbered lists, to-do lists "- [ ] task", tables (GFM), code blocks, $$…$$ equations.
- **Bold** for the key term at the start of a list item or definition.
- ==Highlight== for the few figures, dates or terms the reader must not miss (at most one or two per section).
- > Quote, for words someone said or wrote (a client, a participant, an author, a source), or a reference sentence the note cites. Keep the exact words, and who said it: end the quote with a line "> — Name" when the note says who.
- A line "---" alone, to separate the major parts of a long note (not between every section).
- A web address alone on its own line becomes a link card: put each important link of the note alone on a line.
- Callout (highlighted box), type = info | tip | warning | success | danger:
:::callout tip
content (Markdown)
:::
- Columns, side by side (2 or 3), separated by a line "+++":
:::columns
left content
+++
right content
:::
- Collapsible section for long secondary material (raw data, annexes, long quotes); the title stays visible:
:::toggle Short title
content
:::
${opts.toc ? '- Put the line [toc] at the very top: it becomes an automatic table of contents.\n' : ''}
LAYOUT
${LAYOUT_BRIEF[opts.layout]}

RULES
- Use a block only when the content calls for it: no empty sections, no decorative callouts, at most one callout per section, no emojis.
- Do not add a title at the very top (the note already has one): start with the first section${opts.toc ? ' (after [toc])' : ''}. But KEEP every line of the note, including a first line that looks like a title, a date, a place or a list of participants: put it as the opening paragraph or inside the first section.
- Reply with the restructured note only, no introduction, no code fence around it.`
}

/* ──────────────────────────────────────────────
   Directive Markdown → editor HTML
   ────────────────────────────────────────────── */

const CALLOUT_TYPES = new Set(['info', 'tip', 'warning', 'success', 'danger'])
const OPEN_RE = /^\s*:::\s*(callout|columns|toggle)\b\s*(.*)$/i
const CLOSE_RE = /^\s*:::\s*$/
const TOC_RE = /^\s*\[(?:toc|TOC|sommaire)\]\s*$/
/** A web address alone on its line (bare, <…> or [url](url)) becomes a link card. */
const URL_LINE_RE =
  /^\s*(?:<(https?:\/\/[^\s>]+)>|\[[^\]]*\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/\S+))\s*$/

/** ==text== → <mark> (the editor's highlight), outside code. */
function toHighlights(html: string): string {
  return html
    .split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>)/g)
    .map((part, i) =>
      i % 2 === 1 ? part : part.replace(/==(?=\S)([^=<>\n]+?)(?<=\S)==/g, '<mark>$1</mark>'),
    )
    .join('')
}

/** Editor to-do lists: marked writes <li><input type="checkbox">, TipTap reads data-type="taskList". */
function toTaskLists(html: string): string {
  return html.replace(
    /<ul>\s*((?:<li>\s*<input\b[^>]*type="checkbox"[^>]*>[\s\S]*?<\/li>\s*)+)<\/ul>/g,
    (_m, items: string) => {
      const lis = items.match(/<li>\s*<input\b[^>]*>[\s\S]*?<\/li>/g) ?? []
      const converted = lis.map((li) => {
        const checked = /<input\b[^>]*\bchecked\b/.test(li)
        const inner = li
          .replace(/^<li>\s*<input\b[^>]*>\s*/, '')
          .replace(/<\/li>$/, '')
          .trim()
        const body = /^<p>/.test(inner) ? inner : `<p>${inner}</p>`
        return `<li data-type="taskItem" data-checked="${checked}">${body}</li>`
      })
      return `<ul data-type="taskList">${converted.join('')}</ul>`
    },
  )
}

function convertBlocks(lines: string[]): string {
  const out: string[] = []
  let buffer: string[] = []
  const flush = () => {
    const md = buffer.join('\n').trim()
    buffer = []
    if (md) out.push(toHighlights(toTaskLists(markdownToNoteHtml(md))))
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (TOC_RE.test(line)) {
      flush()
      out.push('<div data-type="outline-block"></div>')
      continue
    }
    const url = URL_LINE_RE.exec(line)
    if (url) {
      flush()
      const href = (url[1] || url[2] || url[3] || '').replace(/[.,;:!?)]+$/, '')
      out.push(`<div data-type="link-preview-block" data-url="${escapeHtml(href)}"></div>`)
      continue
    }
    const open = OPEN_RE.exec(line)
    if (!open) {
      buffer.push(line)
      continue
    }
    // Find the matching close, allowing nested directives.
    let depth = 1
    let j = i + 1
    for (; j < lines.length; j++) {
      if (OPEN_RE.test(lines[j]!)) depth++
      else if (CLOSE_RE.test(lines[j]!) && --depth === 0) break
    }
    const inner = lines.slice(i + 1, j)
    flush()
    const kind = open[1]!.toLowerCase()
    const arg = open[2]!.trim()
    if (kind === 'callout') {
      const [first, ...rest] = arg.split(/\s+/)
      const type = first && CALLOUT_TYPES.has(first.toLowerCase()) ? first.toLowerCase() : 'info'
      const label = (first && CALLOUT_TYPES.has(first.toLowerCase()) ? rest.join(' ') : arg).trim()
      const body = convertBlocks(label ? [`**${label}**`, '', ...inner] : inner) || '<p></p>'
      out.push(`<div data-type="callout-block" data-callout-type="${type}">${body}</div>`)
    } else if (kind === 'columns') {
      const cols: string[][] = [[]]
      let d = 0
      for (const l of inner) {
        if (OPEN_RE.test(l)) d++
        else if (CLOSE_RE.test(l)) d--
        if (d === 0 && /^\s*\+\+\+\s*$/.test(l)) cols.push([])
        else cols[cols.length - 1]!.push(l)
      }
      const filled = cols
        .map((c) => convertBlocks(c))
        .filter(Boolean)
        .slice(0, 3)
      if (filled.length >= 2) {
        out.push(
          `<div data-type="columns" cols="${filled.length}">${filled
            .map((html, index) => `<div data-type="column" index="${index}">${html}</div>`)
            .join('')}</div>`,
        )
      } else if (filled[0]) {
        out.push(filled[0])
      }
    } else {
      // Collapsible section: the title stays visible above the folded content.
      if (arg) out.push(`<p><strong>${escapeHtml(arg)}</strong></p>`)
      const body = convertBlocks(inner)
      if (body) out.push(`<div data-type="toggle-block" data-opened="false">${body}</div>`)
    }
    i = j
  }
  flush()
  return out.join('\n')
}

/**
 * The model's answer → note HTML: directives become the editor's blocks, [Image n] placeholders
 * become the note's images again (any image the model dropped is put back at the end).
 */
export function structuredMarkdownToNoteHtml(markdown: string, images: SourceImage[] = []): string {
  const used = new Set<number>()
  const withImages = markdown.replace(/\[Image (\d+)(?::[^\]]*)?\]/g, (m, n: string) => {
    const img = images.find((i) => i.index === Number(n))
    if (!img) return m
    used.add(img.index)
    return `IMAGEPLACEHOLDER${img.index}X`
  })
  let html = convertBlocks(withImages.replace(/\r\n/g, '\n').split('\n'))
  const imgTag = (img: SourceImage) =>
    `<img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt || '')}">`
  html = html
    .replace(/<p>\s*IMAGEPLACEHOLDER(\d+)X\s*<\/p>/g, (_m, n: string) => {
      const img = images.find((i) => i.index === Number(n))
      return img ? `<p>${imgTag(img)}</p>` : ''
    })
    .replace(/IMAGEPLACEHOLDER(\d+)X/g, (_m, n: string) => {
      const img = images.find((i) => i.index === Number(n))
      return img ? imgTag(img) : ''
    })
  const missing = images.filter((img) => !used.has(img.index))
  if (missing.length) html += `\n${missing.map((img) => `<p>${imgTag(img)}</p>`).join('\n')}`
  return html
}

/* ──────────────────────────────────────────────
   Safety net: the structure must keep the content
   ────────────────────────────────────────────── */

function contentWords(text: string): string[] {
  return (
    text
      .toLowerCase()
      .normalize('NFC')
      .match(/[\p{L}\p{N}]{4,}/gu) ?? []
  )
}

/**
 * Share of the original's distinct words (4+ letters) still present in the result. A pure
 * re-layout keeps nearly all of them; a rewrite or a cut drops many.
 */
export function wordCoverage(original: string, result: string): number {
  const before = new Set(contentWords(original))
  if (before.size === 0) return 1
  const after = new Set(contentWords(result))
  let kept = 0
  for (const w of before) if (after.has(w)) kept++
  return kept / before.size
}

/* ──────────────────────────────────────────────
   Recovery: put back the lines the model dropped
   ────────────────────────────────────────────── */

/**
 * Models often drop a line they take for a title or metadata (« Séance du lundi 27 octobre · Julien
 * Moreau », « Atelier du vendredi · 12 participants »), which alone can fail the coverage check on a
 * short note. Every source line whose words are mostly absent from the result is restored verbatim:
 * lines before the first kept line go on top, the others at the end. Only when the model kept most
 * of the note (≥ 60 % of its words): a wholesale rewrite must still fail the check.
 */
export function restoreDroppedLines(source: string, markdown: string): string {
  const after = new Set(contentWords(markdown))
  const lines = source.split('\n')
  const head: string[] = []
  const tail: string[] = []
  let seenKept = false
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || /^\[Image \d+/.test(line)) continue
    const words = contentWords(line)
    if (words.length === 0) continue
    const missing = words.filter((w) => !after.has(w)).length
    const dropped = missing / words.length >= 0.6
    if (!dropped) {
      seenKept = true
      continue
    }
    ;(seenKept ? tail : head).push(line)
  }
  if (!head.length && !tail.length) return markdown
  // A few dropped lines are an oversight; many mean the model rewrote the note, and appending the
  // originals would hide that from the coverage check (and duplicate the text): leave it to fail.
  if (wordCoverage(source, markdown) < 0.6) return markdown
  const parts = [head.join('\n\n'), markdown.trim(), tail.join('\n\n')].filter(Boolean)
  return parts.join('\n\n')
}
