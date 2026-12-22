/**
 * Model Markdown → note HTML.
 *
 * Models write Markdown with `$…$` / `$$…$$` math. Running that straight through a Markdown
 * parser breaks formulas (`a_1 … b_2` becomes italics) and keeps any raw HTML the model wrote.
 * Formulas are set aside first, the Markdown is converted and sanitized, then the formulas come
 * back as the editor's math nodes.
 */
import { marked } from 'marked'
import { sanitizeRichHtml } from '@/lib/sanitize-content'

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function markdownToNoteHtml(markdown: string): string {
  const formulas: Array<{ latex: string; block: boolean }> = []
  const keep = (latex: string, block: boolean) => {
    formulas.push({ latex: latex.trim(), block })
    return `MATHPLACEHOLDER${formulas.length - 1}X`
  }
  const protectedMd = (markdown || '')
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, latex: string) => `\n\n${keep(latex, true)}\n\n`)
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, latex: string) => `\n\n${keep(latex, true)}\n\n`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, latex: string) => keep(latex, false))
    .replace(/(?<![\\$\w])\$(?!\s)([^\n$]+?)(?<!\s)\$(?![\w$])/g, (_m, latex: string) =>
      keep(latex, false),
    )

  const html = sanitizeRichHtml(marked.parse(protectedMd, { gfm: true, breaks: false }) as string)

  return html
    .replace(/<p>\s*MATHPLACEHOLDER(\d+)X\s*<\/p>/g, (_m, i: string) => {
      const f = formulas[Number(i)]!
      return `<div data-type="math-equation" data-latex="${escapeAttr(f.latex)}"></div>`
    })
    .replace(/MATHPLACEHOLDER(\d+)X/g, (_m, i: string) => {
      const f = formulas[Number(i)]!
      return f.block
        ? `<div data-type="math-equation" data-latex="${escapeAttr(f.latex)}"></div>`
        : `<span data-type="inline-math" data-latex="${escapeAttr(f.latex)}"></span>`
    })
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
