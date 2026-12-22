/**
 * Deck (version 2) → standalone HTML presentation.
 *
 * Every slide is laid out on a fixed 1280×720 stage that is scaled to the window, so what the
 * user sees is what PowerPoint export and printing produce. Formulas and charts are rendered on
 * the server (KaTeX, inline SVG/CSS): the file works without running any library in the page.
 * The small script only handles navigation, shrinking text that overflows, and speaker notes.
 */
import katex from 'katex'
import { hasInlineMath, splitInlineMath, type ChartSlide, type Deck, type Slide } from './spec'
import { SLIDE_THEMES, type SlideTheme } from './themes'
import { baseLang, isRtlLang } from './language'

/** Copied from npm packages by scripts/copy-assets.mjs. */
const FONT_STYLES = ['/vendor/fonts/inter/wght.css', '/vendor/fonts/literata/wght.css']
const MATH_STYLE = '/vendor/katex/katex.min.css'

function esc(value: string | undefined | null): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Keep units with their number and French punctuation with its word (no orphan "°C" or "?"). */
function typo(value: string): string {
  return value
    .replace(/(\d) (?=(?:%|°|‰|€|\$|£|k€|M€|Md€|km|kg|cm|mm|ms|h\b|min\b))/g, '$1\u202f')
    .replace(/ ([:;!?»])/g, '\u202f$1')
    .replace(/« /g, '«\u202f')
}

/** Inline `$…$` math inside slide text, the rest escaped. */
function rich(value: string | undefined | null): string {
  const text = value ?? ''
  if (!text.includes('$')) return esc(typo(text))
  return splitInlineMath(text)
    .map((part) => {
      if (part.math) {
        try {
          return katex.renderToString(part.text, {
            throwOnError: true,
            displayMode: false,
            output: 'html',
            strict: 'ignore',
          })
        } catch {
          return esc(`$${part.text}$`)
        }
      }
      return esc(typo(part.text))
    })
    .join('')
}

function safeImageUrl(url: string): string | null {
  if (
    /^(https?:)?\/\//i.test(url) ||
    url.startsWith('/') ||
    /^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(url)
  )
    return url
  return null
}

function formatNumber(value: number, lang: string): string {
  try {
    return new Intl.NumberFormat(lang || 'fr', { maximumFractionDigits: 2 }).format(value)
  } catch {
    return String(value)
  }
}

// ── Charts ───────────────────────────────────────────────────────────────────

function chartPalette(t: SlideTheme): string[] {
  return [t.accent, t.accent2, t.muted, t.text, t.line]
}

function renderBar(slide: ChartSlide, t: SlideTheme, lang: string, width: number): string {
  const max = Math.max(...slide.data.map((d) => Math.abs(d.value)), 1)
  const longLabels = slide.data.length > 6 || slide.data.some((d) => d.label.length > 14)
  const unit = slide.unit ? `<span class="unit">${esc(slide.unit)}</span>` : ''
  if (longLabels) {
    const rows = slide.data
      .map((d) => {
        const pct = Math.max(1, Math.round((Math.abs(d.value) / max) * 100))
        return `<div class="hbar"><div class="hbar-label">${esc(d.label)}</div><div class="hbar-track"><div class="hbar-fill" style="width:${pct}%"></div></div><div class="hbar-value">${formatNumber(d.value, lang)}${unit}</div></div>`
      })
      .join('')
    return `<div class="hbars" style="width:${width}px">${rows}</div>`
  }
  const bars = slide.data
    .map((d, i) => {
      const pct = Math.max(1, Math.round((Math.abs(d.value) / max) * 100))
      const highlight = d.value === Math.max(...slide.data.map((x) => x.value)) ? ' top' : ''
      return `<div class="vbar${highlight}" data-i="${i}"><div class="vbar-value">${formatNumber(d.value, lang)}${unit}</div><div class="vbar-col" style="height:${pct}%"></div><div class="vbar-label">${esc(d.label)}</div></div>`
    })
    .join('')
  return `<div class="vbars" style="width:${width}px">${bars}</div>`
}

function renderLine(slide: ChartSlide, t: SlideTheme, lang: string, width: number): string {
  const h = 380
  const padX = 56
  const padTop = 40
  const padBottom = 56
  const values = slide.data.map((d) => d.value)
  const min = Math.min(0, ...values)
  const max = Math.max(...values)
  const range = max - min || 1
  const x = (i: number) => padX + (i / Math.max(1, slide.data.length - 1)) * (width - padX * 2)
  const y = (v: number) => padTop + (1 - (v - min) / range) * (h - padTop - padBottom)
  const pts = slide.data.map((d, i) => `${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ')
  const grid = [0, 0.5, 1]
    .map((f) => {
      const gy = padTop + f * (h - padTop - padBottom)
      return `<line x1="${padX}" x2="${width - padX}" y1="${gy}" y2="${gy}" stroke="${t.line}" stroke-width="1"/>`
    })
    .join('')
  const dots = slide.data
    .map((d, i) => {
      const cx = x(i)
      const cy = y(d.value)
      return `<circle cx="${cx}" cy="${cy}" r="6" fill="${t.accent}"/><text x="${cx}" y="${cy - 16}" text-anchor="middle" font-size="18" font-weight="600" fill="${t.text}">${esc(formatNumber(d.value, lang))}${esc(slide.unit ? ` ${slide.unit}` : '')}</text><text x="${cx}" y="${h - 18}" text-anchor="middle" font-size="17" fill="${t.muted}">${esc(d.label.length > 16 ? `${d.label.slice(0, 15)}…` : d.label)}</text>`
    })
    .join('')
  return `<svg class="line-chart" viewBox="0 0 ${width} ${h}" width="${width}" height="${h}" role="img">${grid}<polyline points="${pts}" fill="none" stroke="${t.accent}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>${dots}</svg>`
}

function renderPie(slide: ChartSlide, t: SlideTheme, lang: string): string {
  const total = slide.data.reduce((s, d) => s + Math.max(0, d.value), 0) || 1
  const colors = chartPalette(t)
  const r = 120
  const c = 2 * Math.PI * r
  let offset = 0
  const rings = slide.data
    .map((d, i) => {
      const len = (Math.max(0, d.value) / total) * c
      const ring = `<circle cx="160" cy="160" r="${r}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="56" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 160 160)"/>`
      offset += len
      return ring
    })
    .join('')
  const legend = slide.data
    .map((d, i) => {
      const pct = Math.round((Math.max(0, d.value) / total) * 100)
      return `<li><span class="swatch" style="background:${colors[i % colors.length]}"></span><span class="legend-label">${esc(d.label)}</span><span class="legend-value">${pct} %</span></li>`
    })
    .join('')
  void lang
  return `<div class="pie"><svg viewBox="0 0 320 320" width="320" height="320" role="img">${rings}</svg><ul class="legend">${legend}</ul></div>`
}

// ── Slides ───────────────────────────────────────────────────────────────────

function heading(title: string | undefined): string {
  return title ? `<h2 class="st">${rich(title)}</h2>` : ''
}

/** Title at the top, the body centred in the space left below it. */
function titled(title: string | undefined, body: string): string {
  return `${heading(title)}<div class="content">${body}</div>`
}

function renderBody(slide: Slide, deck: Deck, t: SlideTheme, index: number): string {
  switch (slide.layout) {
    case 'title':
      return `<div class="cover-band"></div><div class="cover"><h1 class="cover-title">${rich(slide.title)}</h1>${slide.subtitle ? `<p class="cover-sub">${rich(slide.subtitle)}</p>` : ''}</div>`
    case 'section': {
      const n = deck.slides.slice(0, index + 1).filter((s) => s.layout === 'section').length
      return `<div class="section"><div class="section-num">${String(n).padStart(2, '0')}</div><h2 class="section-title">${rich(slide.title)}</h2>${slide.subtitle ? `<p class="section-sub">${rich(slide.subtitle)}</p>` : ''}</div>`
    }
    case 'points': {
      const numbered = slide.points.length >= 3 && slide.points.every((p) => p.detail)
      const items = slide.points
        .map(
          (p, i) =>
            `<li><span class="mark">${numbered ? i + 1 : ''}</span><div><div class="pt">${rich(p.text)}</div>${p.detail ? `<div class="pd">${rich(p.detail)}</div>` : ''}</div></li>`,
        )
        .join('')
      return titled(
        slide.title,
        `<ul class="points${numbered ? ' numbered' : ''}${slide.points.length <= 3 ? ' roomy' : ''}">${items}</ul>`,
      )
    }
    case 'statement':
      return `<div class="statement">${slide.title ? `<p class="eyebrow">${rich(slide.title)}</p>` : ''}<p class="statement-text">${rich(slide.statement)}</p>${slide.support ? `<p class="statement-support">${rich(slide.support)}</p>` : ''}</div>`
    case 'columns': {
      const cols = slide.columns
        .map((c) => `<div class="card"><h3>${rich(c.heading)}</h3><p>${rich(c.text)}</p></div>`)
        .join('')
      return titled(slide.title, `<div class="cards n${slide.columns.length}">${cols}</div>`)
    }
    case 'compare': {
      const side = (s: { heading: string; points: string[] }, cls: string) =>
        `<div class="card side ${cls}"><h3>${rich(s.heading)}</h3><ul>${s.points.map((p) => `<li>${rich(p)}</li>`).join('')}</ul></div>`
      return titled(
        slide.title,
        `<div class="compare">${side(slide.left, 'left')}${side(slide.right, 'right')}</div>${slide.verdict ? `<p class="verdict">${rich(slide.verdict)}</p>` : ''}`,
      )
    }
    case 'steps': {
      const horizontal = slide.steps.length <= 4 && slide.steps.every((s) => s.text.length <= 110)
      const steps = slide.steps
        .map(
          (s) =>
            `<li><div class="step-dot"></div><div class="step-label">${rich(s.label)}</div><div class="step-text">${rich(s.text)}</div></li>`,
        )
        .join('')
      return titled(
        slide.title,
        `<ol class="steps ${horizontal ? 'h' : 'v'} n${slide.steps.length}">${steps}</ol>`,
      )
    }
    case 'figures': {
      const figs = slide.figures
        .map(
          (f) =>
            `<div class="figure"><div class="fig-value">${rich(f.value)}</div><div class="fig-label">${rich(f.label)}</div></div>`,
        )
        .join('')
      return titled(
        slide.title,
        `<div class="figures n${slide.figures.length}">${figs}</div>${slide.context ? `<p class="context">${rich(slide.context)}</p>` : ''}`,
      )
    }
    case 'chart': {
      const width = slide.takeaway ? 720 : 1080
      const chart =
        slide.kind === 'line'
          ? renderLine(slide, t, deck.lang, width)
          : slide.kind === 'pie'
            ? renderPie(slide, t, deck.lang)
            : renderBar(slide, t, deck.lang, width)
      return titled(
        slide.title,
        `<div class="chart-row${slide.takeaway ? ' with-takeaway' : ''}"><div class="chart">${chart}</div>${slide.takeaway ? `<p class="takeaway">${rich(slide.takeaway)}</p>` : ''}</div>`,
      )
    }
    case 'table': {
      const head = slide.headers.map((h) => `<th>${rich(h)}</th>`).join('')
      const rows = slide.rows
        .map((r) => `<tr>${r.map((c) => `<td>${rich(c)}</td>`).join('')}</tr>`)
        .join('')
      return titled(
        slide.title,
        `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`,
      )
    }
    case 'formula': {
      const formulas = slide.formulas
        .map((f) => {
          let math: string
          try {
            math = katex.renderToString(f.latex, {
              displayMode: true,
              throwOnError: true,
              output: 'html',
              strict: 'ignore',
            })
          } catch {
            math = `<code>${esc(f.latex)}</code>`
          }
          return `<div class="formula"><div class="math">${math}</div>${f.meaning ? `<p class="meaning">${rich(f.meaning)}</p>` : ''}</div>`
        })
        .join('')
      return titled(
        slide.title,
        `<div class="formulas n${slide.formulas.length}">${formulas}</div>${slide.explanation ? `<p class="context">${rich(slide.explanation)}</p>` : ''}`,
      )
    }
    case 'image': {
      const url = safeImageUrl(slide.image.url)
      const side =
        slide.caption || slide.points?.length
          ? `<div class="image-side">${slide.caption ? `<p class="caption">${rich(slide.caption)}</p>` : ''}${slide.points?.length ? `<ul class="mini">${slide.points.map((p) => `<li>${rich(p)}</li>`).join('')}</ul>` : ''}</div>`
          : ''
      return titled(
        slide.title,
        `<div class="image-row${side ? ' with-side' : ''}"><div class="image-frame">${url ? `<img src="${esc(url)}" alt="${esc(slide.image.alt || slide.title)}" onerror="this.parentNode.classList.add('missing');this.remove()"/>` : ''}</div>${side}</div>`,
      )
    }
    case 'quote':
      return `<figure class="quote"><div class="quote-mark">“</div><blockquote>${rich(slide.quote)}</blockquote>${slide.source ? `<figcaption>${rich(slide.source)}</figcaption>` : ''}</figure>`
    case 'takeaways': {
      const items = slide.points
        .map(
          (p) =>
            `<li><span class="check"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span>${rich(p)}</span></li>`,
        )
        .join('')
      return titled(slide.title, `<ul class="takeaways">${items}</ul>`)
    }
  }
}

function css(t: SlideTheme): string {
  return `
:root{--bg:${t.bg};--surface:${t.surface};--surface2:${t.surfaceAlt};--text:${t.text};--muted:${t.muted};--line:${t.line};--accent:${t.accent};--on-accent:${t.onAccent};--accent2:${t.accent2};--fh:${t.heading};--fb:${t.body};}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:${t.dark ? '#000' : '#2a2a2a'};font-family:var(--fb);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
body{overflow:hidden}
.viewport{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}
.stage{width:1280px;height:720px;position:relative;flex:none;transform-origin:center center;background:var(--bg)}
.slide{position:absolute;inset:0;background:var(--bg);color:var(--text);display:none;overflow:hidden}
.slide.active{display:block}
.frame{--k:1;position:absolute;inset:64px 88px 84px 88px;display:flex;flex-direction:column}
.content{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;padding-bottom:12px}
.st{flex:none;font-family:var(--fh);font-weight:600;font-size:calc(var(--k)*44px);line-height:1.15;letter-spacing:-0.01em;margin:0 0 calc(var(--k)*28px);max-width:1040px;color:var(--text);text-wrap:balance}
.cover-title,.section-title,.statement-text,.quote blockquote{text-wrap:balance}
.pt,.pd,.card p,.step-text,.fig-label,.takeaways li,.statement-support,.cover-sub,.context,.takeaway,.verdict{text-wrap:pretty}
[dir=rtl] *{letter-spacing:0!important}
.st::before{content:"";display:block;width:44px;height:5px;border-radius:3px;background:var(--accent);margin-bottom:22px}
.foot{position:absolute;left:88px;right:88px;bottom:30px;display:flex;justify-content:space-between;gap:24px;font-size:16px;color:var(--muted)}
.foot span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.l-title .foot{display:none}
/* cover */
.cover-band{position:absolute;inset-inline-start:0;top:0;bottom:0;width:18px;background:var(--accent)}
.cover{position:absolute;left:120px;right:120px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
.cover-title{font-family:var(--fh);font-weight:600;font-size:calc(var(--k)*66px);line-height:1.08;letter-spacing:-0.02em;margin:0;max-width:1000px}
.cover-sub{font-size:calc(var(--k)*27px);line-height:1.4;color:var(--muted);margin:32px 0 0;max-width:900px}
/* section */
.section{flex:1;display:flex;flex-direction:column;justify-content:center}
.section-num{font-family:var(--fh);font-size:110px;line-height:1;color:var(--accent);font-weight:600}
.section-title{font-family:var(--fh);font-weight:600;font-size:calc(var(--k)*54px);line-height:1.12;margin:24px 0 0;max-width:1000px}
.section-sub{font-size:calc(var(--k)*25px);color:var(--muted);margin:20px 0 0;max-width:900px;line-height:1.4}
/* points */
.points{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:calc(var(--k)*26px)}
.points.roomy{gap:calc(var(--k)*40px)}
.points li{display:flex;gap:24px;align-items:flex-start}
.points .mark{flex:none;width:13px;height:13px;margin-top:calc(var(--k)*14px);border-radius:3px;background:var(--accent)}
.points.numbered .mark{width:46px;height:46px;margin-top:-2px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:22px;color:var(--on-accent)}
.pt{font-size:calc(var(--k)*31px);line-height:1.32;font-weight:500}
.pd{font-size:calc(var(--k)*23px);line-height:1.42;color:var(--muted);margin-top:8px}
/* statement */
.statement{flex:1;display:flex;flex-direction:column;justify-content:center;max-width:1000px}
.eyebrow{font-size:calc(var(--k)*22px);font-weight:600;color:var(--accent);margin:0 0 24px}
.statement-text{font-family:var(--fh);font-weight:600;font-size:calc(var(--k)*50px);line-height:1.18;letter-spacing:-0.01em;margin:0}
.statement-support{font-size:calc(var(--k)*25px);line-height:1.45;color:var(--muted);margin:32px 0 0;max-width:900px}
/* cards */
.cards{display:grid;gap:26px}
.cards.n2{grid-template-columns:1fr 1fr}.cards.n3{grid-template-columns:1fr 1fr 1fr}.cards.n4{grid-template-columns:1fr 1fr}
.card{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:calc(var(--k)*34px) calc(var(--k)*32px);border-top:5px solid var(--accent);overflow:hidden}
.card h3{font-size:calc(var(--k)*28px);line-height:1.25;margin:0 0 14px;font-weight:600}
.card p{font-size:calc(var(--k)*23px);line-height:1.45;margin:0;color:var(--muted)}
.cards.n4 .card{padding:calc(var(--k)*22px) calc(var(--k)*26px)}
.cards.n2 .card h3,.cards.n3 .card h3{font-size:calc(var(--k)*30px)}.cards.n2 .card p,.cards.n3 .card p{font-size:calc(var(--k)*25px)}
/* compare */
.compare{display:grid;grid-template-columns:1fr 1fr;gap:28px}
.side.right{border-top-color:var(--accent2)}
.side ul{margin:0;padding:0;padding-inline-start:24px;display:flex;flex-direction:column;gap:14px}
.side li{font-size:calc(var(--k)*24px);line-height:1.38}
.side li::marker{color:var(--muted)}
.verdict{margin:26px 0 0;padding:20px 26px;background:var(--surface2);border-radius:12px;font-size:calc(var(--k)*24px);line-height:1.4;font-weight:500}
/* steps */
.steps{list-style:none;margin:0;padding:0}
.steps.h{display:grid;gap:32px;position:relative}
.steps.h.n2{grid-template-columns:repeat(2,1fr)}.steps.h.n3{grid-template-columns:repeat(3,1fr)}.steps.h.n4{grid-template-columns:repeat(4,1fr)}
.steps.h::before{content:"";position:absolute;left:0;right:0;top:11px;height:3px;background:var(--line)}
.steps.h li{position:relative}
.steps.h .step-dot{width:24px;height:24px;border-radius:50%;background:var(--accent);border:5px solid var(--bg);box-sizing:content-box;margin:-5px 0 22px;margin-inline-start:-5px;position:relative}
.step-label{font-size:calc(var(--k)*22px);font-weight:700;color:var(--accent);margin-bottom:8px}
.step-text{font-size:calc(var(--k)*25px);line-height:1.38}
.steps.v{display:flex;flex-direction:column;gap:calc(var(--k)*24px);border-inline-start:3px solid var(--line);margin-inline-start:10px;padding-inline-start:34px}
.steps.v li{position:relative}
.steps.v .step-dot{position:absolute;inset-inline-start:-46px;top:6px;width:18px;height:18px;border-radius:50%;background:var(--accent);border:4px solid var(--bg);box-sizing:content-box}
.steps.v .step-label{display:inline;margin-inline-end:12px}
.steps.v .step-text{display:inline;font-size:calc(var(--k)*28px)}
.steps.v .step-label{font-size:calc(var(--k)*25px)}
/* figures */
.figures{display:grid;gap:36px}
.figures.n1{grid-template-columns:1fr}.figures.n2{grid-template-columns:1fr 1fr}.figures.n3{grid-template-columns:repeat(3,1fr)}.figures.n4{grid-template-columns:repeat(4,1fr)}
.figure{padding:28px 0 0;border-top:3px solid var(--accent)}
.fig-value{font-family:var(--fh);font-weight:600;font-size:calc(var(--k)*76px);line-height:1;color:var(--accent);letter-spacing:-0.02em}
.figures.n4 .fig-value{font-size:calc(var(--k)*54px)}
.figures.n1{max-width:900px}.figures.n1 .figure{padding-top:36px}
.figures.n1 .fig-value{font-size:calc(var(--k)*132px)}.figures.n1 .fig-label{font-size:calc(var(--k)*32px);line-height:1.3;margin-top:24px}
.fig-label{font-size:calc(var(--k)*24px);line-height:1.38;margin-top:18px}
.context{font-size:calc(var(--k)*23px);line-height:1.45;color:var(--muted);margin:40px 0 0;max-width:1000px}
/* chart */
.chart-row{display:flex;gap:48px;align-items:center}
.chart{flex:none}
.takeaway{flex:1;font-size:calc(var(--k)*27px);line-height:1.4;font-weight:500;margin:0;padding-inline-start:28px;border-inline-start:4px solid var(--accent)}
.vbars{display:flex;align-items:flex-end;gap:24px;height:390px}
.vbar{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;min-width:0}
.vbar-col{width:72%;background:var(--muted);opacity:.55;border-radius:8px 8px 0 0;min-height:4px}
.vbar.top .vbar-col{background:var(--accent);opacity:1}
.vbar-value{font-size:21px;font-weight:600;margin-bottom:10px;white-space:nowrap}
.vbar-label{font-size:19px;color:var(--muted);margin-top:12px;text-align:center;line-height:1.25;height:48px;overflow:hidden}
.unit{font-weight:500;color:var(--muted);margin-inline-start:4px;font-size:.85em}
.hbars{display:flex;flex-direction:column;gap:16px}
.hbar{display:grid;grid-template-columns:240px 1fr 120px;gap:18px;align-items:center}
.hbar-label{font-size:20px;text-align:end;line-height:1.25}
.hbar-track{height:30px;background:var(--surface2);border-radius:6px;overflow:hidden}
.hbar-fill{height:100%;background:var(--accent);border-radius:6px}
.hbar-value{font-size:20px;font-weight:600}
.pie{display:flex;align-items:center;gap:48px}
.legend{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:14px}
.legend li{display:flex;align-items:center;gap:14px;font-size:23px}
.swatch{width:18px;height:18px;border-radius:4px;flex:none}
.legend-value{font-weight:700;margin-inline-start:auto;padding-inline-start:18px}
/* table */
.table-wrap{border:1px solid var(--line);border-radius:14px;overflow:hidden}
table{width:100%;border-collapse:collapse}
th{background:var(--surface2);text-align:start;font-size:calc(var(--k)*22px);font-weight:600;padding:calc(var(--k)*16px) 22px}
td{font-size:calc(var(--k)*22px);line-height:1.35;padding:calc(var(--k)*15px) 22px;border-top:1px solid var(--line);vertical-align:top}
tbody tr:nth-child(even) td{background:var(--surface)}
/* formula */
.formulas{display:flex;flex-direction:column;gap:20px}
.formula{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:calc(var(--k)*22px) 32px;text-align:center}
.formula .math{font-size:calc(var(--k)*36px);overflow:hidden}
.formulas.n1 .math{font-size:calc(var(--k)*46px)}
.formula .katex-display{margin:.2em 0}
.meaning{font-size:calc(var(--k)*23px);color:var(--muted);margin:12px 0 0}
/* image */
.image-row{display:flex;gap:44px;flex:1;min-height:0;align-items:stretch;max-height:480px}
.image-frame{flex:1;min-width:0;background:var(--surface);border:1px solid var(--line);border-radius:16px;display:flex;align-items:center;justify-content:center;overflow:hidden;max-height:470px}
.image-frame img{max-width:100%;max-height:100%;object-fit:contain;display:block}
.image-frame.missing::after{content:"";width:72px;height:72px;opacity:.35;background:currentColor;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.5'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='9' cy='9' r='2'/%3E%3Cpath d='m21 15-5-5L5 21'/%3E%3C/svg%3E") center/contain no-repeat}
.image-row.with-side .image-frame{flex:1.45}
.image-side{flex:1;display:flex;flex-direction:column;justify-content:center;gap:20px}
.caption{font-size:calc(var(--k)*26px);line-height:1.45;margin:0;font-weight:500}
.mini{margin:0;padding:0;padding-inline-start:22px;display:flex;flex-direction:column;gap:10px}
.mini li{font-size:calc(var(--k)*23px);line-height:1.4;color:var(--muted)}
/* quote */
.quote{flex:1;margin:0;display:flex;flex-direction:column;justify-content:center;max-width:1020px}
.quote-mark{font-family:var(--fh);font-size:150px;line-height:.7;color:var(--accent);height:70px}
.quote blockquote{font-family:var(--fh);font-weight:500;font-size:calc(var(--k)*42px);line-height:1.3;margin:0}
.quote figcaption{font-size:calc(var(--k)*22px);color:var(--muted);margin-top:30px}
.quote figcaption::before{content:"— "}
/* takeaways */
.takeaways{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:calc(var(--k)*28px)}
.takeaways li{display:flex;gap:24px;align-items:flex-start;font-size:calc(var(--k)*30px);line-height:1.38;font-weight:500}
.check{flex:none;width:44px;height:44px;border-radius:50%;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;margin-top:-1px}
/* chrome (not in print, hidden when embedded) */
.chrome{position:fixed;left:0;right:0;bottom:0;z-index:5}
.progress{height:4px;background:rgba(255,255,255,.12)}
.progress div{height:100%;background:${t.accent};width:0;transition:width .25s ease}
.nav{position:fixed;top:50%;transform:translateY(-50%);width:52px;height:52px;border-radius:50%;border:0;background:rgba(0,0,0,.45);color:#fff;font-size:28px;cursor:pointer;opacity:0;transition:opacity .2s;z-index:6}
.viewport:hover~.nav,.nav:hover{opacity:1}
.nav.prev{left:16px}.nav.next{right:16px}
.notes{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);width:min(900px,92vw);max-height:32vh;overflow:auto;background:rgba(15,15,15,.92);color:#f2f2f2;font-size:17px;line-height:1.55;padding:18px 22px;border-radius:12px;display:none;z-index:7}
.notes.open{display:block}
.notes b{display:block;font-size:13px;color:#bbb;margin-bottom:6px;font-weight:600}
body.embedded .chrome,body.embedded .nav,body.embedded .notes{display:none!important}
body.embedded{background:var(--bg)}
@media print{
  @page{size:1280px 720px;margin:0}
  html,body{height:auto;overflow:visible;background:var(--bg)}
  .viewport{position:static;display:block}
  .stage{transform:none!important;height:auto;background:none}
  .slide{display:block!important;position:relative;width:1280px;height:720px;break-after:page;page-break-after:always}
  .chrome,.nav,.notes{display:none!important}
}`
}

const SCRIPT = `
(function(){
var slides=[].slice.call(document.querySelectorAll('.slide'));
var total=slides.length,current=0;
var stage=document.querySelector('.stage');
var notes=document.getElementById('notes');
var embedded=false;try{embedded=window.self!==window.top}catch(e){embedded=true}
if(embedded)document.body.classList.add('embedded');
function fitStage(){var s=Math.min(window.innerWidth/1280,window.innerHeight/720);stage.style.transform='scale('+s+')'}
function fitText(slide){var f=slide.querySelector('.frame,.cover');if(!f)return;var k=1;f.style.setProperty('--k',k);
  while(k>0.66&&(f.scrollHeight>f.clientHeight+2||f.scrollWidth>f.clientWidth+2)){k-=0.04;f.style.setProperty('--k',k.toFixed(2))}}
function show(i){if(i<0||i>=total)return;slides[current].classList.remove('active');current=i;slides[i].classList.add('active');
  var p=document.getElementById('bar');if(p)p.style.width=((i+1)/total*100)+'%';
  if(notes){var n=slides[i].getAttribute('data-notes')||'';notes.querySelector('span').textContent=n||'—'}
  try{parent.postMessage({type:'slideChange',current:i+1,total:total},'*')}catch(e){}}
window.changeSlide=function(d){show(Math.min(total-1,Math.max(0,current+d)))};
window.goToSlide=function(n){show(n-1)};
slides.forEach(function(s){s.classList.add('active');fitText(s);s.classList.remove('active')});
slides[0].classList.add('active');show(0);fitStage();
window.addEventListener('resize',fitStage);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){slides.forEach(function(s){var a=s.classList.contains('active');s.classList.add('active');fitText(s);if(!a)s.classList.remove('active')})});
document.addEventListener('keydown',function(e){
  if(e.key==='ArrowRight'||e.key==='PageDown'||e.key===' '){e.preventDefault();changeSlide(1)}
  else if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();changeSlide(-1)}
  else if(e.key==='Home')show(0);else if(e.key==='End')show(total-1);
  else if(e.key==='n'||e.key==='N'){if(notes)notes.classList.toggle('open')}
  else if(e.key==='f'||e.key==='F'){var d=document.documentElement;if(!document.fullscreenElement&&d.requestFullscreen)d.requestFullscreen();else if(document.exitFullscreen)document.exitFullscreen()}});
window.addEventListener('message',function(e){var d=e.data||{};if(d.type==='navigate')changeSlide(d.dir>0?1:-1);if(d.type==='goTo')show((d.index|0)-1)});
if(location.hash==='#print')setTimeout(function(){window.print()},900);
var tx=null;document.addEventListener('touchstart',function(e){tx=e.touches[0].clientX},{passive:true});
document.addEventListener('touchend',function(e){if(tx===null)return;var dx=e.changedTouches[0].clientX-tx;if(Math.abs(dx)>40)changeSlide(dx<0?1:-1);tx=null},{passive:true});
})();`

const NOTES_LABEL: Record<string, string> = {
  fr: 'Notes de l’orateur',
  en: 'Speaker notes',
  es: 'Notas del orador',
  de: 'Sprechernotizen',
  it: 'Note del relatore',
  pt: 'Notas do apresentador',
  nl: 'Sprekersnotities',
  pl: 'Notatki prelegenta',
  ru: 'Заметки докладчика',
  zh: '演讲者备注',
  ja: '発表者ノート',
  ko: '발표자 노트',
  ar: 'ملاحظات المتحدث',
  fa: 'یادداشت‌های سخنران',
  hi: 'वक्ता के नोट्स',
  tr: 'Konuşmacı notları',
}

interface RenderDeckOptions {
  labels?: { notes: string }
  /** Address of this server, for a page that is opened outside of it (a downloaded file). */
  assetOrigin?: string
}

export function renderDeckHtml(deck: Deck, opts: RenderDeckOptions = {}): string {
  const t = SLIDE_THEMES[deck.theme] ?? SLIDE_THEMES.papier
  const total = deck.slides.length
  const hasMath = deck.slides.some(
    (s) => s.layout === 'formula' || hasInlineMath(JSON.stringify(s)),
  )
  const slides = deck.slides
    .map((slide, i) => {
      const body = renderBody(slide, deck, t, i)
      const inner = slide.layout === 'title' ? body : `<div class="frame">${body}</div>`
      return `<section class="slide l-${slide.layout}" data-notes="${esc(slide.notes)}" aria-label="${i + 1} / ${total}">${inner}<footer class="foot"><span>${esc(deck.title)}</span><span dir="ltr">${i + 1} / ${total}</span></footer></section>`
    })
    .join('\n')
  const notesLabel =
    opts.labels?.notes ?? `${NOTES_LABEL[baseLang(deck.lang)] ?? NOTES_LABEL.en} (N)`
  const styles = [...FONT_STYLES, ...(hasMath ? [MATH_STYLE] : [])]
    .map((href) => `<link rel="stylesheet" href="${opts.assetOrigin ?? ''}${href}">`)
    .join('\n')
  return `<!DOCTYPE html>
<html lang="${esc(deck.lang || 'fr')}"${isRtlLang(deck.lang) ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(deck.title)}</title>
${styles}
<style>${css(t)}</style>
</head>
<body>
<div class="viewport"><div class="stage">
${slides}
</div></div>
<button class="nav prev" onclick="changeSlide(-1)" aria-label="‹">‹</button>
<button class="nav next" onclick="changeSlide(1)" aria-label="›">›</button>
<div class="notes" id="notes"><b>${esc(notesLabel)}</b><span></span></div>
<div class="chrome"><div class="progress"><div id="bar"></div></div></div>
<script>${SCRIPT}</script>
</body>
</html>`
}
