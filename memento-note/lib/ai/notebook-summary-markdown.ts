/** Markdown helpers for the notebook summary dialog (clean-up, citations, table of contents). */

const EMOJI =
  /(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D(?:\p{Extended_Pictographic}))*\s?/gu

/**
 * Makes any summary (including ones generated before the prompt was rewritten) readable:
 * no emojis, no title repeating the dialog's, « • » runs turned into real list items.
 */
export function cleanSummaryMarkdown(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').replace(EMOJI, '').split('\n')
  const out: string[] = []
  for (const line of lines) {
    // The dialog already shows the title.
    if (/^#\s+/.test(line)) continue
    const trimmed = line.trim()
    if (trimmed.includes('•')) {
      const parts = trimmed
        .split(/\s*•\s*/)
        .map((p) => p.trim())
        .filter(Boolean)
      if (parts.length > 0) {
        if (!trimmed.startsWith('•') && parts.length > 0 && !/^[-*]\s/.test(trimmed)) {
          // Text before the first bullet stays a paragraph.
          out.push(parts.shift()!)
          out.push('')
        }
        for (const p of parts) out.push(`- ${p}`)
        continue
      }
    }
    out.push(line.replace(/^(#{2,6})\s+/, '$1 '))
  }
  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** [n] citations (not already links) become links the renderer shows as note chips. */
export function linkCitations(md: string): string {
  return md.replace(/\[(\d{1,3})\](?!\()/g, '[$1](#note-$1)')
}

type TocEntry = { id: string; text: string; level: 2 | 3 }

function headingText(raw: string): string {
  return raw
    .replace(/\[(\d{1,3})\]/g, '')
    .replace(/[*_`]/g, '')
    .trim()
}

/** Section list, in document order; ids are positional so the renderer can match them. */
export function buildToc(md: string): TocEntry[] {
  const toc: TocEntry[] = []
  let inFence = false
  for (const line of md.split('\n')) {
    if (/^```/.test(line.trim())) inFence = !inFence
    if (inFence) continue
    const m = /^(#{2,3})\s+(.+)$/.exec(line)
    if (!m) continue
    toc.push({
      id: `summary-section-${toc.length}`,
      text: headingText(m[2]),
      level: m[1].length === 2 ? 2 : 3,
    })
  }
  return toc
}

/**
 * Remark plugin: top-level ## and ### headings get the same positional ids as buildToc
 * (both walk the headings at the start of a line, in order).
 */
export function remarkSectionIds() {
  return (tree: {
    children?: Array<{ type: string; depth?: number; data?: Record<string, unknown> }>
  }) => {
    let i = 0
    for (const node of tree.children ?? []) {
      if (node.type !== 'heading' || (node.depth !== 2 && node.depth !== 3)) continue
      const data = (node.data ??= {})
      data.hProperties = {
        ...((data.hProperties as Record<string, unknown>) ?? {}),
        id: `summary-section-${i++}`,
      }
    }
  }
}
