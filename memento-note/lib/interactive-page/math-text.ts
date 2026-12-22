/**
 * Math inside the text fields of a page (titles, captions, labels, table cells, narration…).
 *
 * The model writes inline math as $…$ (sometimes \(…\) or $$…$$, sometimes forgets the dollars).
 * Readers must never see raw LaTeX: it is rendered with KaTeX where HTML is possible
 * (`mathTextToHtml`, `protectMath`) and turned into plain text elsewhere (`plainText`).
 * French decimal commas (0,2) are kept tight inside math (KaTeX would add a space after a comma).
 */
import katex from 'katex'

// $…$ : no space right after the opening or before the closing dollar, closing not followed by a digit
// (« 5 $ et 20 $ » is money, not math).
const INLINE_MATH_RE = /\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/g
const NAKED_LATEX_RE = /\\(?:[A-Za-z]{2,}|[,;:!%])/

type MathSegment = { type: 'text' | 'math'; value: string }

/** « 0,2 » → « 0{,}2 » so KaTeX does not insert a space after the comma. */
export function fixDecimalComma(tex: string): string {
  return tex.replace(/(\d),(\d)/g, '$1{,}$2')
}

/** \(…\), \[…\] and $$…$$ → $…$ (inline). */
export function normalizeMathDelimiters(text: string): string {
  return text
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, m: string) => `$${m.trim()}$`)
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, m: string) => `$${m.trim()}$`)
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, m: string) => `$${m.trim()}$`)
}

export function splitMath(input: string): MathSegment[] {
  const text = normalizeMathDelimiters(input)
  const out: MathSegment[] = []
  let last = 0
  for (const m of text.matchAll(INLINE_MATH_RE)) {
    const idx = m.index ?? 0
    if (idx > last) out.push({ type: 'text', value: text.slice(last, idx) })
    out.push({ type: 'math', value: m[1] ?? '' })
    last = idx + m[0].length
  }
  if (last < text.length) out.push({ type: 'text', value: text.slice(last) })
  return out
}

export function hasMath(text: string): boolean {
  return splitMath(text).some((s) => s.type === 'math')
}

/** LaTeX command outside any $…$ — the model forgot the delimiters. */
export function hasNakedLatex(text: string): boolean {
  return splitMath(text).some((s) => s.type === 'text' && NAKED_LATEX_RE.test(s.value))
}

const SYMBOLS: Record<string, string> = {
  times: '×',
  cdot: '·',
  approx: '≈',
  neq: '≠',
  ne: '≠',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  rightarrow: '→',
  to: '→',
  Rightarrow: '⇒',
  leftarrow: '←',
  leftrightarrow: '↔',
  pm: '±',
  infty: '∞',
  circ: '°',
  dots: '…',
  ldots: '…',
  cdots: '…',
  div: '÷',
  sim: '∼',
  propto: '∝',
  Omega: 'Ω',
  omega: 'ω',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  epsilon: 'ε',
  eta: 'η',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  phi: 'φ',
  Sigma: 'Σ',
  sum: 'Σ',
  deg: '°',
  degree: '°',
}
const SUP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
  '+': '⁺',
  n: 'ⁿ',
}
const SUB: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
}

function mapChars(s: string, table: Record<string, string>): string | null {
  let out = ''
  for (const ch of s) {
    const r = table[ch]
    if (!r) return null
    out += r
  }
  return out
}

/** LaTeX → readable plain text (for aria-labels, <title>, contexts that cannot hold HTML). */
export function latexToPlain(tex: string): string {
  let s = tex
  for (let i = 0; i < 3; i++) {
    s = s.replace(
      /\\(?:text|textbf|textit|mathrm|mathbf|mathit|operatorname|mathcal|boldsymbol)\s*\{([^{}]*)\}/g,
      '$1',
    )
  }
  for (let i = 0; i < 3; i++) {
    s = s.replace(
      /\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g,
      (_, a: string, b: string) =>
        `${/[+\-−\s]/.test(a.trim()) ? `(${a})` : a}/${/[+\-−\s]/.test(b.trim()) ? `(${b})` : b}`,
    )
  }
  s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
  s = s.replace(/\\(?:left|right|big|Big|bigg|Bigg)\s*([()[\]|.])/g, (_, c: string) =>
    c === '.' ? '' : c,
  )
  s = s.replace(/\\[,;:!]|\\ |~/g, ' ').replace(/\\quad|\\qquad/g, ' ')
  s = s.replace(/\{,\}/g, ',').replace(/\\%/g, '%').replace(/\\&/g, '&').replace(/\\_/g, '_')
  s = s.replace(/\\([A-Za-z]+)/g, (_m, name: string) => SYMBOLS[name] ?? '')
  s = s.replace(/\^\{([^{}]*)\}|\^([0-9+\-n])/g, (_m, a?: string, b?: string) => {
    const body = a ?? b ?? ''
    return mapChars(body, SUP) ?? `^${body.length > 1 ? `(${body})` : body}`
  })
  s = s.replace(/_\{([^{}]*)\}|_([0-9])/g, (_m, a?: string, b?: string) => {
    const body = a ?? b ?? ''
    return mapChars(body, SUB) ?? `_${body}`
  })
  s = s.replace(/[{}]/g, '').replace(/\\/g, '')
  return s.replace(/[ \t]+/g, ' ').trim()
}

/** Plain text of a field: math and stray LaTeX turned into readable characters. */
export function plainText(text: string): string {
  return splitMath(text)
    .map((seg) =>
      seg.type === 'math' || NAKED_LATEX_RE.test(seg.value) ? latexToPlain(seg.value) : seg.value,
    )
    .join('')
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function renderTex(tex: string, displayMode = false): string {
  try {
    return katex.renderToString(fixDecimalComma(tex), {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
    })
  } catch {
    return escapeHtml(latexToPlain(tex))
  }
}

/** HTML for a one-line text field containing $…$ (text escaped, math rendered). */
export function mathTextToHtml(text: string): string {
  return splitMath(text)
    .map((seg) => {
      if (seg.type === 'math') return renderTex(seg.value)
      return escapeHtml(NAKED_LATEX_RE.test(seg.value) ? latexToPlain(seg.value) : seg.value)
    })
    .join('')
}

/**
 * For markdown fields: swap math for placeholders before `marked`, restore rendered KaTeX after.
 * Stray LaTeX outside dollars is flattened to plain text first.
 */
export function protectMath(md: string): { text: string; restore: (html: string) => string } {
  const slots: string[] = []
  const text = splitMath(md)
    .map((seg) => {
      if (seg.type === 'math') {
        slots.push(renderTex(seg.value))
        return `%%MATH${slots.length - 1}%%`
      }
      return NAKED_LATEX_RE.test(seg.value) ? latexToPlain(seg.value) : seg.value
    })
    .join('')
  return {
    text,
    restore: (html) => {
      let out = html
      slots.forEach((frag, i) => {
        out = out.replace(`%%MATH${i}%%`, () => frag)
      })
      return out
    },
  }
}

/**
 * One-line fields (captions, labels, titles…) are plain text, but the model sometimes writes Markdown in
 * them: a "> quote" with "> — Name" under it, **bold**, "## title", "- item". Drop the markers so the
 * reader never sees them (the words are kept; $…$ is left alone).
 */
export function stripLineMarkdown(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*(?:>\s*)+/, '')
        .replace(/^\s*#{1,6}\s+/, '')
        .replace(/^\s*[-*+]\s+(?=\S)/, ''),
    )
    .filter((line) => line.trim())
    .join(' ')
    .replace(/\*\*(?=\S)([^*]+?)(?<=\S)\*\*/g, '$1')
    .replace(/__(?=\S)([^_]+?)(?<=\S)__/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
