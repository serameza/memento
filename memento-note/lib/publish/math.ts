import katex from 'katex'
import type { CheerioAPI } from 'cheerio'

const SKIP_TAGS = new Set(['pre', 'code', 'script', 'style', 'annotation', 'math', 'textarea'])

function attrEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function convertDelimiters(text: string): string {
  let out = text
  // \[ … \] and $$ … $$ → display equation
  out = out.replace(
    /\\\[([\s\S]+?)\\\]/g,
    (_, l: string) =>
      `</p><div data-type="math-equation" data-latex="${attrEscape(l.trim())}"></div><p>`,
  )
  out = out.replace(
    /\$\$([\s\S]+?)\$\$/g,
    (_, l: string) =>
      `</p><div data-type="math-equation" data-latex="${attrEscape(l.trim())}"></div><p>`,
  )
  // \( … \) → inline equation
  out = out.replace(
    /\\\(([\s\S]+?)\\\)/g,
    (_, l: string) => `<span data-type="inline-math" data-latex="${attrEscape(l.trim())}"></span>`,
  )
  // $ … $ → inline equation, with the usual guards so "from $5 to $10" stays a price:
  // opening $ is followed by a non-space, closing $ is preceded by a non-space and not followed by a digit.
  out = out.replace(
    /(?<![\\$\d])\$(?![\s$])([^\n$]*?[^\s$\\])\$(?![\d$])/g,
    (_, l: string) => `<span data-type="inline-math" data-latex="${attrEscape(l.trim())}"></span>`,
  )
  return out
}

/**
 * Turns LaTeX delimiters found in TEXT (never in attributes, code blocks or already rendered math)
 * into the editor's math nodes. Text arrives HTML-escaped, so it is decoded for the LaTeX source.
 */
export function convertMathDelimiters(html: string): string {
  if (!html || !/[$\\]/.test(html)) return html
  const tokens = html.split(/(<[^>]*>)/)
  let skipDepth = 0
  let changed = false
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]
    if (tok.startsWith('<')) {
      const m = tok.match(/^<\s*(\/)?\s*([a-zA-Z][\w:-]*)/)
      if (!m) continue
      const name = m[2].toLowerCase()
      if (!SKIP_TAGS.has(name)) continue
      if (m[1]) {
        if (skipDepth > 0) skipDepth--
      } else if (!/\/\s*>$/.test(tok)) {
        skipDepth++
      }
      continue
    }
    if (skipDepth > 0 || !tok || !/[$\\]/.test(tok)) continue
    const decoded = tok
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
    const converted = convertDelimiters(decoded)
    if (converted !== decoded) {
      // keep the rest of the text escaped; only our generated markup stays as markup
      tokens[i] = converted
        .split(
          /(<\/p><div data-type="math-equation"[^>]*><\/div><p>|<span data-type="inline-math"[^>]*><\/span>)/,
        )
        .map((part, idx) =>
          idx % 2 === 1
            ? part
            : part.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
        )
        .join('')
      changed = true
    }
  }
  return changed ? tokens.join('').replace(/<p>\s*<\/p>/g, '') : html
}

function renderLatex(latex: string, displayMode: boolean): string | null {
  const src = latex.trim()
  if (!src) return null
  try {
    return katex.renderToString(src, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      maxExpand: 1000,
      maxSize: 50,
    })
  } catch {
    return null
  }
}

/** Replaces the editor's math nodes by server-rendered KaTeX. Nodes that already hold KaTeX output are left alone. */
export function renderMathNodes($: CheerioAPI): void {
  $('div[data-type="math-equation"], div.math-equation-block').each((_, el) => {
    const $el = $(el)
    if ($el.find('.katex').length) return
    const latex = $el.attr('data-latex') || $el.text()
    const rendered = renderLatex(latex, true)
    if (rendered) $el.replaceWith(`<div class="r-math-display">${rendered}</div>`)
    else if (latex.trim())
      $el.replaceWith($('<div class="r-math-display r-math-fallback"></div>').text(latex.trim()))
    else $el.remove()
  })
  $('span[data-type="inline-math"], span.inline-math').each((_, el) => {
    const $el = $(el)
    if ($el.find('.katex').length || $el.closest('.katex').length) return
    const latex = $el.attr('data-latex') || $el.text()
    const rendered = renderLatex(latex, false)
    if (rendered) $el.replaceWith(`<span class="r-math-inline">${rendered}</span>`)
    else if (latex.trim())
      $el.replaceWith($('<span class="r-math-inline r-math-fallback"></span>').text(latex.trim()))
    else $el.remove()
  })
}
