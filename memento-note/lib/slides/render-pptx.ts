/**
 * Deck (version 2) → PowerPoint file.
 *
 * Positions mirror the HTML renderer: the 1280×720 stage maps to PowerPoint's 13.33×7.5 inch
 * wide layout at 96 px per inch, so `px(…)` converts a CSS measure directly. Charts are native
 * (editable in PowerPoint), speaker notes go to the notes pane, and the note's own images are
 * embedded. PowerPoint has no LaTeX: formulas are written in Unicode math notation.
 */
import PptxGenJS from 'pptxgenjs'
import { readFile } from 'fs/promises'
import path from 'path'
import { splitInlineMath, type Deck, type Slide } from './spec'
import { SLIDE_THEMES, type SlideTheme } from './themes'
import { isRtlLang } from './language'

const px = (v: number) => v / 96
const pt = (cssPx: number) => Math.round(cssPx * 0.75)
const hex = (c: string) => c.replace('#', '').toUpperCase()

const LEFT = px(88)
const WIDTH = px(1104)
const TITLE_Y = px(64)

const GREEK: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  phi: 'φ',
  varphi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Pi: 'Π',
  Sigma: 'Σ',
  Phi: 'Φ',
  Omega: 'Ω',
}
const SYMBOLS: Record<string, string> = {
  times: '×',
  cdot: '·',
  div: '÷',
  pm: '±',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  neq: '≠',
  ne: '≠',
  approx: '≈',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  Rightarrow: '⇒',
  Leftrightarrow: '⇔',
  infty: '∞',
  sum: '∑',
  prod: '∏',
  int: '∫',
  partial: '∂',
  nabla: '∇',
  in: '∈',
  forall: '∀',
  exists: '∃',
  cup: '∪',
  cap: '∩',
  subset: '⊂',
  ldots: '…',
  cdots: '⋯',
  degree: '°',
  circ: '°',
  propto: '∝',
  equiv: '≡',
  mapsto: '↦',
  quad: ' ',
  qquad: '  ',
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
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
  x: 'ˣ',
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
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  i: 'ᵢ',
  j: 'ⱼ',
  n: 'ₙ',
  x: 'ₓ',
  a: 'ₐ',
  e: 'ₑ',
  o: 'ₒ',
}

function script(text: string, map: Record<string, string>, marker: string): string {
  const chars = [...text]
  return chars.every((c) => map[c]) ? chars.map((c) => map[c]).join('') : `${marker}(${text})`
}

/** Best-effort LaTeX → readable Unicode for PowerPoint. */
export function latexToUnicode(latex: string): string {
  let s = latex
  for (let i = 0; i < 4; i++) {
    s = s
      .replace(/\\(?:d|t)?frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)')
      .replace(/\\sqrt\{([^{}]*)\}/g, '√($1)')
      .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^{}]*)\}/g, '$1')
      .replace(/\\(?:vec|overrightarrow)\{([^{}]*)\}/g, '$1⃗')
      .replace(/\\xrightarrow\{([^{}]*)\}/g, ' →($1) ')
      .replace(/\^\{([^{}]*)\}/g, (_m, t: string) => script(t, SUP, '^'))
      .replace(/_\{([^{}]*)\}/g, (_m, t: string) => script(t, SUB, '_'))
  }
  return s
    .replace(/\^([A-Za-z0-9+-])/g, (_m, t: string) => script(t, SUP, '^'))
    .replace(/_([A-Za-z0-9])/g, (_m, t: string) => script(t, SUB, '_'))
    .replace(
      /\\([A-Za-z]+)/g,
      (m, name: string) =>
        GREEK[name] ??
        SYMBOLS[name] ??
        (/^(left|right|big|Big|displaystyle|limits)$/.test(name) ? '' : m),
    )
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Inline `$…$` in slide text → Unicode. */
function plain(text: string | undefined): string {
  return splitInlineMath(text ?? '')
    .map((part) => (part.math ? latexToUnicode(part.text) : part.text))
    .join('')
}

const NOTES_ROOT = path.join(process.cwd(), 'data', 'uploads', 'notes')

/** The user's own uploaded image as a data URI; anything else is skipped (no remote fetches). */
async function loadImage(url: string, userId: string): Promise<string | null> {
  const m = url.match(/^\/uploads\/notes\/(.+)$/)
  if (!m) return null
  const rel = decodeURIComponent(m[1]!.split('?')[0]!)
  const full = path.normalize(path.join(NOTES_ROOT, rel))
  if (!full.startsWith(path.join(NOTES_ROOT, userId) + path.sep)) return null
  const ext = path.extname(full).slice(1).toLowerCase()
  const mime =
    ext === 'jpg' || ext === 'jpeg' ? 'jpeg' : ['png', 'gif', 'webp'].includes(ext) ? ext : null
  if (!mime || mime === 'webp') return null // PowerPoint cannot display WebP
  try {
    const data = await readFile(full)
    return `image/${mime};base64,${data.toString('base64')}`
  } catch {
    return null
  }
}

function textSize(base: number, text: string, longAt: number): number {
  return text.length > longAt * 1.6 ? base * 0.8 : text.length > longAt ? base * 0.9 : base
}

export async function renderDeckPptx(deck: Deck, opts: { userId: string }): Promise<Buffer> {
  const t: SlideTheme = SLIDE_THEMES[deck.theme] ?? SLIDE_THEMES.papier
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.title = deck.title
  pptx.subject = deck.title
  pptx.rtlMode = isRtlLang(deck.lang)

  // `lang` lets PowerPoint pick the right proofing language and fonts for the deck's script.
  const base = {
    fontFace: t.pptBody,
    color: hex(t.text),
    margin: 0,
    lang: deck.lang || 'fr',
    rtlMode: pptx.rtlMode,
  }
  const muted = hex(t.muted)
  const accent = hex(t.accent)

  const addTitle = (s: PptxGenJS.Slide, title: string) => {
    s.addShape(pptx.ShapeType.rect, {
      x: LEFT,
      y: TITLE_Y,
      w: px(44),
      h: px(5),
      fill: { color: accent },
      line: { type: 'none' },
    })
    s.addText(plain(title), {
      ...base,
      x: LEFT,
      y: TITLE_Y + px(22),
      w: WIDTH,
      h: px(110),
      fontFace: t.pptHeading,
      fontSize: pt(textSize(44, title, 60)),
      bold: true,
      valign: 'top',
      fit: 'shrink',
    })
  }
  const BODY_Y = TITLE_Y + px(150)
  const BODY_H = px(720 - 84) - BODY_Y

  for (let index = 0; index < deck.slides.length; index++) {
    const slide: Slide = deck.slides[index]!
    const s = pptx.addSlide()
    s.background = { color: hex(t.bg) }
    if (slide.layout !== 'title') {
      s.addText(deck.title, {
        ...base,
        x: LEFT,
        y: px(720 - 46),
        w: px(800),
        h: px(24),
        fontSize: 10,
        color: muted,
      })
      s.addText(`${index + 1} / ${deck.slides.length}`, {
        ...base,
        x: px(1280 - 88 - 200),
        y: px(720 - 46),
        w: px(200),
        h: px(24),
        fontSize: 10,
        color: muted,
        align: 'right',
      })
    }
    if (slide.notes) s.addNotes(slide.notes)

    switch (slide.layout) {
      case 'title': {
        s.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0,
          w: px(18),
          h: 7.5,
          fill: { color: accent },
          line: { type: 'none' },
        })
        s.addText(plain(slide.title), {
          ...base,
          x: px(120),
          y: px(170),
          w: px(1040),
          h: px(260),
          fontFace: t.pptHeading,
          fontSize: pt(textSize(66, slide.title, 50)),
          bold: true,
          valign: 'bottom',
          fit: 'shrink',
        })
        if (slide.subtitle) {
          s.addText(plain(slide.subtitle), {
            ...base,
            x: px(120),
            y: px(460),
            w: px(940),
            h: px(100),
            fontSize: pt(27),
            color: muted,
            valign: 'top',
          })
        }
        s.addText('Memento', {
          ...base,
          x: px(980),
          y: px(680),
          w: px(260),
          h: px(22),
          fontSize: 8,
          color: muted,
          align: 'right',
          italic: true,
        })
        break
      }
      case 'section': {
        const n = deck.slides.slice(0, index + 1).filter((x) => x.layout === 'section').length
        s.addText(String(n).padStart(2, '0'), {
          ...base,
          x: LEFT,
          y: px(170),
          w: px(300),
          h: px(130),
          fontFace: t.pptHeading,
          fontSize: pt(110),
          bold: true,
          color: accent,
        })
        s.addText(plain(slide.title), {
          ...base,
          x: LEFT,
          y: px(310),
          w: px(1000),
          h: px(150),
          fontFace: t.pptHeading,
          fontSize: pt(54),
          bold: true,
          valign: 'top',
          fit: 'shrink',
        })
        if (slide.subtitle)
          s.addText(plain(slide.subtitle), {
            ...base,
            x: LEFT,
            y: px(470),
            w: px(900),
            h: px(80),
            fontSize: pt(25),
            color: muted,
            valign: 'top',
          })
        break
      }
      case 'points': {
        addTitle(s, slide.title)
        const numbered = slide.points.length >= 3 && slide.points.every((p) => p.detail)
        const runs: PptxGenJS.TextProps[] = []
        slide.points.forEach((p, i) => {
          runs.push({
            text: plain(p.text),
            options: {
              fontSize: pt(slide.points.length > 4 ? 27 : 31),
              bold: false,
              bullet: numbered ? { type: 'number' } : { code: '25A0' },
              paraSpaceBefore: i ? 14 : 0,
              breakLine: true,
            },
          })
          if (p.detail)
            runs.push({
              text: plain(p.detail),
              options: {
                fontSize: pt(22),
                color: muted,
                indentLevel: 1,
                bullet: false,
                breakLine: true,
              },
            })
        })
        s.addText(runs, {
          ...base,
          x: LEFT,
          y: BODY_Y,
          w: WIDTH,
          h: BODY_H,
          valign: 'middle',
          fit: 'shrink',
        })
        break
      }
      case 'statement': {
        if (slide.title)
          s.addText(plain(slide.title), {
            ...base,
            x: LEFT,
            y: px(180),
            w: WIDTH,
            h: px(40),
            fontSize: pt(22),
            bold: true,
            color: accent,
          })
        s.addText(plain(slide.statement), {
          ...base,
          x: LEFT,
          y: px(230),
          w: px(1000),
          h: px(230),
          fontFace: t.pptHeading,
          fontSize: pt(textSize(50, slide.statement, 90)),
          bold: true,
          valign: 'middle',
          fit: 'shrink',
        })
        if (slide.support)
          s.addText(plain(slide.support), {
            ...base,
            x: LEFT,
            y: px(480),
            w: px(900),
            h: px(110),
            fontSize: pt(25),
            color: muted,
            valign: 'top',
          })
        break
      }
      case 'columns': {
        addTitle(s, slide.title)
        const n = slide.columns.length
        const cols = n === 4 ? 2 : n
        const rows = n === 4 ? 2 : 1
        const gap = px(26)
        const w = (WIDTH - gap * (cols - 1)) / cols
        const h = rows === 2 ? (BODY_H - gap) / 2 : Math.min(BODY_H, px(300))
        const top = rows === 2 ? BODY_Y : BODY_Y + (BODY_H - h) / 2
        slide.columns.forEach((c, i) => {
          const x = LEFT + (i % cols) * (w + gap)
          const y = top + Math.floor(i / cols) * (h + gap)
          s.addShape(pptx.ShapeType.roundRect, {
            x,
            y,
            w,
            h,
            fill: { color: hex(t.surface) },
            line: { color: hex(t.line), width: 1 },
            rectRadius: 0.12,
          })
          s.addShape(pptx.ShapeType.rect, {
            x,
            y,
            w,
            h: px(5),
            fill: { color: accent },
            line: { type: 'none' },
          })
          s.addText(
            [
              {
                text: plain(c.heading),
                options: { fontSize: pt(26), bold: true, breakLine: true, paraSpaceAfter: 8 },
              },
              { text: plain(c.text), options: { fontSize: pt(21), color: muted } },
            ],
            {
              ...base,
              x: x + px(30),
              y: y + px(28),
              w: w - px(60),
              h: h - px(50),
              valign: 'top',
              fit: 'shrink',
            },
          )
        })
        break
      }
      case 'compare': {
        addTitle(s, slide.title)
        const gap = px(28)
        const w = (WIDTH - gap) / 2
        const h = slide.verdict ? BODY_H - px(100) : BODY_H
        ;[slide.left, slide.right].forEach((side, i) => {
          const x = LEFT + i * (w + gap)
          s.addShape(pptx.ShapeType.roundRect, {
            x,
            y: BODY_Y,
            w,
            h,
            fill: { color: hex(t.surface) },
            line: { color: hex(t.line), width: 1 },
            rectRadius: 0.12,
          })
          s.addShape(pptx.ShapeType.rect, {
            x,
            y: BODY_Y,
            w,
            h: px(5),
            fill: { color: i ? hex(t.accent2) : accent },
            line: { type: 'none' },
          })
          s.addText(
            [
              {
                text: plain(side.heading),
                options: { fontSize: pt(26), bold: true, breakLine: true, paraSpaceAfter: 10 },
              },
              ...side.points.map((p) => ({
                text: plain(p),
                options: { fontSize: pt(22), bullet: true, breakLine: true, paraSpaceBefore: 6 },
              })),
            ],
            {
              ...base,
              x: x + px(30),
              y: BODY_Y + px(28),
              w: w - px(60),
              h: h - px(50),
              valign: 'top',
              fit: 'shrink',
            },
          )
        })
        if (slide.verdict) {
          s.addShape(pptx.ShapeType.roundRect, {
            x: LEFT,
            y: BODY_Y + h + px(24),
            w: WIDTH,
            h: px(72),
            fill: { color: hex(t.surfaceAlt) },
            line: { type: 'none' },
            rectRadius: 0.1,
          })
          s.addText(plain(slide.verdict), {
            ...base,
            x: LEFT + px(26),
            y: BODY_Y + h + px(24),
            w: WIDTH - px(52),
            h: px(72),
            fontSize: pt(22),
            bold: true,
            valign: 'middle',
            fit: 'shrink',
          })
        }
        break
      }
      case 'steps': {
        addTitle(s, slide.title)
        const horizontal = slide.steps.length <= 4 && slide.steps.every((x) => x.text.length <= 110)
        if (horizontal) {
          const n = slide.steps.length
          const gap = px(32)
          const w = (WIDTH - gap * (n - 1)) / n
          const lineY = BODY_Y + px(70)
          s.addShape(pptx.ShapeType.line, {
            x: LEFT,
            y: lineY,
            w: WIDTH,
            h: 0,
            line: { color: hex(t.line), width: 2 },
          })
          slide.steps.forEach((step, i) => {
            const x = LEFT + i * (w + gap)
            s.addShape(pptx.ShapeType.ellipse, {
              x,
              y: lineY - px(12),
              w: px(24),
              h: px(24),
              fill: { color: accent },
              line: { color: hex(t.bg), width: 3 },
            })
            s.addText(
              [
                {
                  text: plain(step.label),
                  options: {
                    fontSize: pt(21),
                    bold: true,
                    color: accent,
                    breakLine: true,
                    paraSpaceAfter: 6,
                  },
                },
                { text: plain(step.text), options: { fontSize: pt(23) } },
              ],
              { ...base, x, y: lineY + px(30), w, h: px(220), valign: 'top', fit: 'shrink' },
            )
          })
        } else {
          s.addText(
            slide.steps.map((step) => ({
              text: `${plain(step.label)}  ${plain(step.text)}`,
              options: {
                fontSize: pt(23),
                bullet: { code: '25CF' },
                breakLine: true,
                paraSpaceBefore: 10,
              },
            })),
            { ...base, x: LEFT, y: BODY_Y, w: WIDTH, h: BODY_H, valign: 'middle', fit: 'shrink' },
          )
        }
        break
      }
      case 'figures': {
        addTitle(s, slide.title)
        const n = slide.figures.length
        const gap = px(36)
        const w = (WIDTH - gap * (n - 1)) / n
        const top = BODY_Y + px(40)
        slide.figures.forEach((f, i) => {
          const x = LEFT + i * (w + gap)
          s.addShape(pptx.ShapeType.rect, {
            x,
            y: top,
            w,
            h: px(3),
            fill: { color: accent },
            line: { type: 'none' },
          })
          s.addText(plain(f.value), {
            ...base,
            x,
            y: top + px(24),
            w,
            h: px(90),
            fontFace: t.pptHeading,
            fontSize: pt(n === 4 ? 54 : 72),
            bold: true,
            color: accent,
            fit: 'shrink',
          })
          s.addText(plain(f.label), {
            ...base,
            x,
            y: top + px(125),
            w,
            h: px(110),
            fontSize: pt(23),
            valign: 'top',
            fit: 'shrink',
          })
        })
        if (slide.context)
          s.addText(plain(slide.context), {
            ...base,
            x: LEFT,
            y: top + px(270),
            w: WIDTH,
            h: px(70),
            fontSize: pt(22),
            color: muted,
            valign: 'top',
          })
        break
      }
      case 'chart': {
        addTitle(s, slide.title)
        const chartW = slide.takeaway ? px(740) : WIDTH
        const labels = slide.data.map((d) => d.label)
        const values = slide.data.map((d) => d.value)
        const common = {
          x: LEFT,
          y: BODY_Y,
          w: chartW,
          h: BODY_H,
          showLegend: slide.kind === 'pie',
          legendPos: 'r' as const,
          legendFontSize: 14,
          legendColor: hex(t.text),
          showValue: true,
          dataLabelFontSize: 13,
          dataLabelColor: hex(t.text),
          catAxisLabelColor: muted,
          valAxisLabelColor: muted,
          catAxisLabelFontSize: 13,
          valAxisLabelFontSize: 12,
          valGridLine: { color: hex(t.line), size: 1 },
          catAxisLineShow: false,
          valAxisLineShow: false,
          chartColors: [accent, hex(t.accent2), muted, hex(t.text), hex(t.line)],
        }
        if (slide.kind === 'pie') {
          s.addChart(pptx.ChartType.doughnut, [{ name: slide.title, labels, values }], {
            ...common,
            holeSize: 55,
            showPercent: true,
            showValue: false,
          })
        } else if (slide.kind === 'line') {
          s.addChart(pptx.ChartType.line, [{ name: slide.title, labels, values }], {
            ...common,
            lineSize: 3,
            lineDataSymbolSize: 9,
            dataLabelPosition: 't',
          })
        } else {
          const horizontal = slide.data.length > 6 || slide.data.some((d) => d.label.length > 14)
          s.addChart(pptx.ChartType.bar, [{ name: slide.title, labels, values }], {
            ...common,
            barDir: horizontal ? 'bar' : 'col',
            barGapWidthPct: 60,
            chartColors: [accent],
            dataLabelPosition: 'outEnd',
          })
        }
        if (slide.takeaway) {
          s.addShape(pptx.ShapeType.rect, {
            x: LEFT + chartW + px(48),
            y: BODY_Y + BODY_H / 2 - px(80),
            w: px(4),
            h: px(160),
            fill: { color: accent },
            line: { type: 'none' },
          })
          s.addText(plain(slide.takeaway), {
            ...base,
            x: LEFT + chartW + px(76),
            y: BODY_Y,
            w: WIDTH - chartW - px(76),
            h: BODY_H,
            fontSize: pt(25),
            bold: true,
            valign: 'middle',
            fit: 'shrink',
          })
        }
        break
      }
      case 'table': {
        addTitle(s, slide.title)
        const rows: PptxGenJS.TableRow[] = [
          slide.headers.map((h) => ({
            text: plain(h),
            options: { bold: true, fill: { color: hex(t.surfaceAlt) } },
          })),
          ...slide.rows.map((r, ri) =>
            r.map((c) => ({
              text: plain(c),
              options: { fill: { color: ri % 2 ? hex(t.surface) : hex(t.bg) } },
            })),
          ),
        ]
        s.addTable(rows, {
          x: LEFT,
          y: BODY_Y,
          w: WIDTH,
          fontFace: t.pptBody,
          fontSize: pt(slide.rows.length > 5 ? 18 : 21),
          color: hex(t.text),
          border: { type: 'solid', color: hex(t.line), pt: 1 },
          margin: 0.1,
          valign: 'middle',
          autoPage: false,
        })
        break
      }
      case 'formula': {
        addTitle(s, slide.title)
        const n = slide.formulas.length
        const gap = px(20)
        const h = Math.min(px(150), (BODY_H - (slide.explanation ? px(80) : 0) - gap * (n - 1)) / n)
        slide.formulas.forEach((f, i) => {
          const y = BODY_Y + i * (h + gap)
          s.addShape(pptx.ShapeType.roundRect, {
            x: LEFT,
            y,
            w: WIDTH,
            h,
            fill: { color: hex(t.surface) },
            line: { color: hex(t.line), width: 1 },
            rectRadius: 0.12,
          })
          s.addText(
            [
              {
                text: latexToUnicode(f.latex),
                options: {
                  fontFace: 'Cambria Math',
                  fontSize: pt(n === 1 ? 44 : 34),
                  breakLine: !!f.meaning,
                },
              },
              ...(f.meaning
                ? [{ text: plain(f.meaning), options: { fontSize: pt(21), color: muted } }]
                : []),
            ],
            {
              ...base,
              x: LEFT + px(24),
              y,
              w: WIDTH - px(48),
              h,
              align: 'center',
              valign: 'middle',
              fit: 'shrink',
            },
          )
        })
        if (slide.explanation) {
          s.addText(plain(slide.explanation), {
            ...base,
            x: LEFT,
            y: BODY_Y + n * (h + gap) + px(10),
            w: WIDTH,
            h: px(70),
            fontSize: pt(22),
            color: muted,
            valign: 'top',
          })
        }
        break
      }
      case 'image': {
        addTitle(s, slide.title)
        const hasSide = !!(slide.caption || slide.points?.length)
        const imgW = hasSide ? px(640) : WIDTH
        const data = await loadImage(slide.image.url, opts.userId)
        s.addShape(pptx.ShapeType.roundRect, {
          x: LEFT,
          y: BODY_Y,
          w: imgW,
          h: BODY_H,
          fill: { color: hex(t.surface) },
          line: { color: hex(t.line), width: 1 },
          rectRadius: 0.12,
        })
        if (data) {
          s.addImage({
            data,
            x: LEFT + px(12),
            y: BODY_Y + px(12),
            w: imgW - px(24),
            h: BODY_H - px(24),
            sizing: { type: 'contain', w: imgW - px(24), h: BODY_H - px(24) },
          })
        }
        if (hasSide) {
          s.addText(
            [
              ...(slide.caption
                ? [
                    {
                      text: plain(slide.caption),
                      options: {
                        fontSize: pt(25),
                        bold: true,
                        breakLine: true,
                        paraSpaceAfter: 12,
                      },
                    },
                  ]
                : []),
              ...(slide.points ?? []).map((p) => ({
                text: plain(p),
                options: {
                  fontSize: pt(21),
                  color: muted,
                  bullet: true,
                  breakLine: true,
                  paraSpaceBefore: 6,
                },
              })),
            ],
            {
              ...base,
              x: LEFT + imgW + px(44),
              y: BODY_Y,
              w: WIDTH - imgW - px(44),
              h: BODY_H,
              valign: 'middle',
              fit: 'shrink',
            },
          )
        }
        break
      }
      case 'quote': {
        s.addText('“', {
          ...base,
          x: LEFT,
          y: px(130),
          w: px(200),
          h: px(140),
          fontFace: t.pptHeading,
          fontSize: pt(150),
          color: accent,
        })
        s.addText(plain(slide.quote), {
          ...base,
          x: LEFT,
          y: px(250),
          w: px(1020),
          h: px(250),
          fontFace: t.pptHeading,
          fontSize: pt(textSize(42, slide.quote, 140)),
          valign: 'top',
          fit: 'shrink',
        })
        if (slide.source)
          s.addText(`— ${plain(slide.source)}`, {
            ...base,
            x: LEFT,
            y: px(520),
            w: px(1000),
            h: px(50),
            fontSize: pt(22),
            color: muted,
          })
        break
      }
      case 'takeaways': {
        addTitle(s, slide.title)
        s.addText(
          slide.points.map((p, i) => ({
            text: plain(p),
            options: {
              fontSize: pt(slide.points.length > 4 ? 27 : 30),
              bullet: { code: '2714' },
              breakLine: true,
              paraSpaceBefore: i ? 16 : 0,
            },
          })),
          { ...base, x: LEFT, y: BODY_Y, w: WIDTH, h: BODY_H, valign: 'middle', fit: 'shrink' },
        )
        break
      }
    }
  }

  return (await pptx.write({ outputType: 'nodebuffer' })) as Buffer
}
