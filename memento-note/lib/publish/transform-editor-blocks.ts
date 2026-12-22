import { type Cheerio, type CheerioAPI } from 'cheerio'
import type { AnyNode, Element } from 'domhandler'
import { parseChartCode } from '@/lib/publish/chart-data'

/**
 * Editor (TipTap) HTML → article HTML.
 *
 * The output is the "canonical article markup" (article-* classes, native <details>, static task
 * lists, link cards…). It is language-neutral and IDEMPOTENT: running it again on its own output,
 * or on a legacy snapshot written by the previous renderer (pub-* classes), changes nothing more.
 * Headings are never rewritten: an h2 stays an h2.
 */

const CALLOUT_TYPES = ['info', 'tip', 'warning', 'success', 'danger'] as const
type CalloutType = (typeof CALLOUT_TYPES)[number]

const LEGACY_CALLOUT_CLASS: Record<string, CalloutType> = {
  'pub-callout-info': 'info',
  'pub-callout-tip': 'tip',
  'pub-callout-warning': 'warning',
}

const LEGACY_CLASS_RENAMES: Record<string, string> = {
  'pub-exercise': 'article-exercise',
  'pub-exercise-header': 'article-exercise-header',
  'pub-exercise-num': 'article-exercise-num',
  'pub-exercise-meta': 'article-exercise-meta',
  'pub-exercise-body': 'article-exercise-body',
  'pub-highlight': 'article-highlight',
  'pub-step': 'article-step',
  'pub-step-num': 'article-step-num',
  'pub-step-body': 'article-step-body',
  'pub-solution-body': 'article-toggle-body',
  'pub-toggle-body': 'article-toggle-body',
}

type Q = Cheerio<AnyNode>

function textOf($el: Q): string {
  return $el.text().replace(/[ ​]/g, ' ').replace(/\s+/g, ' ').trim()
}

function setAttribs($el: Q, attribs: Record<string, string>): void {
  const el = $el.get(0) as Element | undefined
  if (el) el.attribs = { ...attribs }
}

function retag($el: Q, name: string): void {
  const el = $el.get(0) as Element | undefined
  if (el) el.name = name
}

function isHttpUrl(value: string | undefined | null): value is string {
  if (!value) return false
  try {
    const u = new URL(value.trim())
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

function isSafeImageSrc(src: string | undefined | null): src is string {
  if (!src) return false
  const t = src.trim()
  return t.startsWith('/uploads/') || t.startsWith('/api/') || isHttpUrl(t)
}

/* ─── Legacy (pub-*) markup → current markup ───────────────────────────── */
function normalizeLegacyMarkup($: CheerioAPI): void {
  // The old promoteDefinitionBlocks turned plain headings into boxes — give them back.
  $('div.pub-definition').each((_, el) => {
    const $el = $(el)
    const term = textOf($el.children('.pub-definition-term').first())
    const $body = $el.children('.pub-definition-body').first()
    if (term) $el.before($('<h2></h2>').text(term))
    $el.before($body.contents())
    $el.remove()
  })

  $('[class]').each((_, el) => {
    const $el = $(el)
    const classes = ($el.attr('class') || '').split(/\s+/).filter(Boolean)
    if (!classes.some((c) => c in LEGACY_CLASS_RENAMES)) return
    $el.attr('class', classes.map((c) => LEGACY_CLASS_RENAMES[c] ?? c).join(' '))
  })

  // Legacy figures: keep the picture, the caption is derived again from the alt text.
  $('figure.pub-figure').each((_, el) => {
    const $el = $(el)
    const $img = $el.find('img').first()
    $img.removeClass('pub-figure-img')
    if (!$img.attr('class')) $img.removeAttr('class')
    $el.replaceWith($img)
  })
}

/* ─── Things that only make sense inside the editor ────────────────────── */
function removeEditorArtifacts($: CheerioAPI): void {
  $('button, input, textarea, select, option').remove()
  $('[contenteditable]').removeAttr('contenteditable')
  $('form').each((_, el) => {
    $(el).replaceWith($(el).contents())
  })
  $(
    [
      'div[data-type="outline-block"]', // the page has its own table of contents
      '.link-preview-searchable',
      '[data-live-block]',
      '[data-structured-view-block]',
      '[data-database-block]',
      '[data-interactive-demo]',
      '.ProseMirror-trailingBreak',
      '.ProseMirror-gapcursor',
      '.ProseMirror-separator',
    ].join(','),
  ).remove()
  $('[data-id]').removeAttr('data-id')
  $('[data-pm-slice]').removeAttr('data-pm-slice')
}

/* ─── Charts: a static, accessible table instead of a code dump ────────── */
function transformCharts($: CheerioAPI): void {
  $('pre').each((_, el) => {
    const $pre = $(el)
    const $code = $pre.children('code').first()
    const isChart =
      $pre.hasClass('language-chart') ||
      $code.hasClass('language-chart') ||
      $pre.attr('data-language') === 'chart'
    if (!isChart) return
    const chart = parseChartCode($code.length ? $code.text() : $pre.text())
    if (!chart) {
      $pre.remove()
      return
    }
    const $fig = $('<figure class="article-chart"></figure>')
    const $table = $('<table></table>')
    if (chart.title) $table.append($('<caption></caption>').text(chart.title))
    const $body = $('<tbody></tbody>')
    for (const row of chart.rows.slice(0, 60)) {
      const $tr = $('<tr></tr>')
      $tr.append($('<th scope="row"></th>').text(row.label))
      $tr.append($('<td></td>').text(String(row.value)))
      $body.append($tr)
    }
    $table.append($body)
    $fig.append($('<div class="article-table-wrap" tabindex="0"></div>').append($table))
    $pre.replaceWith($fig)
  })
}

/* ─── Link previews → real cards ───────────────────────────────────────── */
function transformLinkPreviews($: CheerioAPI): void {
  $('div[data-type="link-preview-block"]').each((_, el) => {
    const $el = $(el)
    const url = ($el.attr('data-url') || '').trim()
    if (!isHttpUrl(url)) {
      $el.remove()
      return
    }
    let preview: {
      title?: string
      description?: string
      image?: string | null
      siteName?: string | null
    } | null = null
    try {
      const raw = $el.attr('data-preview')
      preview = raw ? JSON.parse(raw) : null
    } catch {
      preview = null
    }
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '')
    const title = (typeof preview?.title === 'string' && preview.title.trim()) || host
    const description = typeof preview?.description === 'string' ? preview.description.trim() : ''
    const image =
      typeof preview?.image === 'string' && isSafeImageSrc(preview.image)
        ? preview.image.trim()
        : ''
    const site = (typeof preview?.siteName === 'string' && preview.siteName.trim()) || host
    const shownUrl = `${host}${parsed.pathname === '/' ? '' : parsed.pathname}`.slice(0, 80)

    const $a = $('<a class="article-linkcard" rel="nofollow ugc noopener noreferrer"></a>').attr(
      'href',
      url,
    )
    if (image) {
      $a.append(
        $(
          '<img class="article-linkcard-img" loading="lazy" decoding="async" alt="" referrerpolicy="no-referrer">',
        ).attr('src', image),
      )
    }
    const $body = $('<span class="article-linkcard-body"></span>')
    $body.append($('<span class="article-linkcard-site"></span>').text(site))
    $body.append($('<span class="article-linkcard-title"></span>').text(title.slice(0, 200)))
    if (description)
      $body.append($('<span class="article-linkcard-desc"></span>').text(description.slice(0, 300)))
    $body.append($('<span class="article-linkcard-url"></span>').text(shownUrl))
    $a.append($body)
    $el.replaceWith($a)
  })
}

/* ─── Callouts ─────────────────────────────────────────────────────────── */
function calloutTypeOf($el: Q): CalloutType {
  const attr = ($el.attr('data-callout-type') || '').toLowerCase()
  if ((CALLOUT_TYPES as readonly string[]).includes(attr)) return attr as CalloutType
  for (const c of ($el.attr('class') || '').split(/\s+/)) {
    if (c in LEGACY_CALLOUT_CLASS) return LEGACY_CALLOUT_CLASS[c]
  }
  return 'info'
}

function transformCallouts($: CheerioAPI): void {
  // deepest first so that a callout inside a callout is converted in place
  $('div[data-type="callout-block"], div[data-callout-type], div.pub-callout')
    .toArray()
    .reverse()
    .forEach((el) => {
      const $el = $(el)
      const type = calloutTypeOf($el)
      retag($el, 'aside')
      setAttribs($el, { class: 'article-callout', 'data-callout': type })
    })
}

/* ─── Toggles → <details> ──────────────────────────────────────────────── */
const SUMMARY_MAX_CHARS = 160

function isSummaryCandidate($first: Q): boolean {
  if (!$first.is('p, h2, h3, h4, h5, h6')) return false
  const len = textOf($first).length
  if (len < 1 || len > SUMMARY_MAX_CHARS) return false
  return $first.find('img, figure, pre, table, .r-math-display, ul, ol').length === 0
}

function transformToggles($: CheerioAPI): void {
  // Legacy snapshot toggles (details.pub-toggle / details.pub-solution)
  $('details.pub-toggle, details.pub-solution').each((_, el) => {
    const $el = $(el)
    const solution = $el.hasClass('pub-solution')
    const open = $el.attr('open') !== undefined
    setAttribs($el, {
      class: solution ? 'article-toggle article-solution' : 'article-toggle',
      ...(open ? { open: '' } : {}),
    })
    $el.children('summary').removeAttr('class').addClass('article-toggle-summary')
  })

  $('div[data-type="toggle-block"]')
    .toArray()
    .reverse()
    .forEach((el) => {
      const $el = $(el)
      const opened = $el.attr('data-opened') !== 'false'
      const $children = $el.children()
      let summaryHtml = ''
      const $first = $children.first()
      // The first block of the toggle is its title — move it, never copy it.
      if ($children.length > 1 && isSummaryCandidate($first)) {
        summaryHtml = ($first.html() || '').trim()
        $first.remove()
      }
      retag($el, 'details')
      setAttribs($el, { class: 'article-toggle', ...(opened ? { open: '' } : {}) })
      $el.wrapInner('<div class="article-toggle-body"></div>')
      $el.prepend(`<summary class="article-toggle-summary">${summaryHtml}</summary>`)
    })
}

/** Toggles with no title of their own get a translated fallback at render time. */
export function fillEmptyToggleSummaries($: CheerioAPI, label: string): void {
  $('summary.article-toggle-summary').each((_, el) => {
    const $el = $(el)
    if (!textOf($el) && !$el.find('img, .katex').length) $el.text(label)
  })
}

/* ─── Columns ──────────────────────────────────────────────────────────── */
function transformColumns($: CheerioAPI): void {
  $('div[data-type="column"]').each((_, el) => setAttribs($(el), { class: 'article-column' }))
  $('div[data-type="columns"]').each((_, el) => {
    const $el = $(el)
    const count = Math.min(
      4,
      Math.max(2, $el.children('.article-column').length || Number($el.attr('cols')) || 2),
    )
    setAttribs($el, { class: 'article-columns', 'data-cols': String(count) })
  })
}

/* ─── Task lists: static check marks, no inputs ────────────────────────── */
function transformTaskLists($: CheerioAPI): void {
  $('ul[data-type="taskList"], ul.contains-task-list').each((_, el) => {
    const $ul = $(el)
    setAttribs($ul, { class: 'article-tasklist' })
    $ul.children('li').each((__, li) => {
      const $li = $(li)
      const checked =
        $li.attr('data-checked') === 'true' || $li.find('> label input[checked]').length > 0
      $li.children('label').remove()
      if (!$li.children('div.article-task-body, div').length) $li.wrapInner('<div></div>')
      $li.children('div').first().attr('class', 'article-task-body')
      $li.prepend('<span class="article-check" aria-hidden="true"></span>')
      setAttribs($li, { class: 'article-task', 'data-checked': checked ? 'true' : 'false' })
    })
  })
}

/* ─── Exercises (callout header "Exercise n" + statement + solution toggle) ─ */
const EXERCISE_START = /^\W*(exercice|exercise|تمرین)\b/i

function isExerciseHeader($el: Q): boolean {
  return (
    $el.is('aside.article-callout') &&
    /^(warning|danger)$/.test($el.attr('data-callout') || '') &&
    EXERCISE_START.test(textOf($el))
  )
}

function isEnonceHeading($el: Q): boolean {
  return $el.is('h2, h3') && /énoncé|enonce|problem|question|statement/i.test(textOf($el))
}

function bundleExerciseSequences($: CheerioAPI): void {
  const nodes = $.root().children().toArray()
  let i = 0
  while (i < nodes.length) {
    const $node = $(nodes[i])
    if (!isExerciseHeader($node)) {
      i++
      continue
    }
    const text = textOf($node)
    const match = text.match(/(exercice|exercise|تمرین)\s*(\d+)?/i)
    const label = match
      ? `${match[1].charAt(0).toUpperCase()}${match[1].slice(1).toLowerCase()}${match[2] ? ` ${match[2]}` : ''}`
      : 'Exercice'
    const meta = text
      .replace(match?.[0] ?? '', '')
      .replace(/^[\s—–:-]+/, '')
      .trim()

    const bodyNodes: AnyNode[] = []
    let solution: AnyNode | null = null
    let j = i + 1
    if (j < nodes.length && isEnonceHeading($(nodes[j]))) {
      bodyNodes.push(nodes[j])
      j++
    }
    while (j < nodes.length) {
      const $sib = $(nodes[j])
      if (isExerciseHeader($sib)) break
      if ($sib.is('details')) {
        $sib.addClass('article-solution')
        solution = nodes[j]
        j++
        break
      }
      if ($sib.is('h2') && bodyNodes.length > 0) break
      bodyNodes.push(nodes[j])
      j++
    }

    const $ex = $(
      '<div class="article-exercise"><div class="article-exercise-header"><span class="article-exercise-num"></span></div><div class="article-exercise-body"></div></div>',
    )
    $ex.find('.article-exercise-num').text(label)
    if (meta)
      $ex
        .find('.article-exercise-header')
        .append($('<span class="article-exercise-meta"></span>').text(meta))
    const $body = $ex.find('.article-exercise-body')
    bodyNodes.forEach((n) => $body.append($(n)))
    $node.before($ex)
    $node.remove()
    if (solution) $ex.append($(solution))
    i = j
  }
}

/* ─── Small structural clean-ups ───────────────────────────────────────── */
function transformCodeBlocks($: CheerioAPI): void {
  $('pre > code[class]').each((_, el) => {
    const $code = $(el)
    const m = ($code.attr('class') || '').match(/(?:^|\s)language-([\w+#.-]{1,24})/)
    if (m && !/^(text|plaintext|none)$/i.test(m[1]))
      $code.parent().attr('data-lang', m[1].toLowerCase())
  })
}

function wrapTables($: CheerioAPI): void {
  $('table').each((_, el) => {
    const $t = $(el)
    if ($t.closest('.article-table-wrap').length) return
    $t.wrap('<div class="article-table-wrap" tabindex="0"></div>')
  })
}

function hardenLinks($: CheerioAPI): void {
  $('a[href]').each((_, el) => {
    const $a = $(el)
    const href = ($a.attr('href') || '').trim()
    if (/^https?:\/\//i.test(href) && !$a.hasClass('article-linkcard'))
      $a.attr('rel', 'nofollow ugc noopener noreferrer')
  })
}

/** Alt texts that are really file names or camera defaults must not become captions. */
export function isMeaningfulAlt(alt: string | undefined | null): boolean {
  const t = (alt || '').replace(/\s+/g, ' ').trim()
  if (t.length < 4) return false
  if (/\.(png|jpe?g|gif|webp|avif|svg|bmp|heic)$/i.test(t)) return false
  if (/^(https?:|\/|data:)/i.test(t)) return false
  if (
    /^(image|img|photo|picture|screenshot|capture|screen shot|dsc|pxl|im)[\s_.-]*[\d\s_.-]*$/i.test(
      t,
    )
  )
    return false
  if (/^[\w.-]+$/.test(t) && /\d{3,}/.test(t)) return false
  return true
}

function transformImages($: CheerioAPI): void {
  $('img').each((_, el) => {
    const $img = $(el)
    if ($img.closest('.katex, figure.article-figure, a.article-linkcard').length) return
    const src = $img.attr('src')
    if (!src || !src.trim()) {
      $img.remove()
      return
    }
    $img.attr('loading', 'lazy').attr('decoding', 'async')
    if (!$img.attr('alt')) $img.attr('alt', '')
    $img.removeAttr('class').removeAttr('width').removeAttr('height')

    // climb out of a lone link; never nest a figure in a <p> or inside inline markup
    let $target: Q = $img as unknown as Q
    const $link = $img.parent('a')
    if ($link.length && $link.contents().length === 1) $target = $link as unknown as Q
    const $parent = $target.parent()
    const $fig = $('<figure class="article-figure"></figure>')
    if ($parent.is('p')) {
      const alone = $parent
        .contents()
        .toArray()
        .every(
          (n) =>
            n === $target.get(0) ||
            (n.type === 'text' && !String((n as { data?: string }).data ?? '').trim()),
        )
      if (!alone) return
      $parent.replaceWith($fig)
      $fig.append($target)
    } else if (
      $parent.is(
        'a, span, strong, em, b, i, u, s, mark, code, sub, sup, h1, h2, h3, h4, h5, h6, summary, figcaption',
      )
    ) {
      return
    } else {
      $target.before($fig)
      $fig.append($target)
    }
    if (isMeaningfulAlt($img.attr('alt')))
      $fig.append(
        $('<figcaption class="article-figure-caption"></figcaption>').text(
          $img.attr('alt')!.trim(),
        ),
      )
  })
}

function removeEmptyParagraphs($: CheerioAPI): void {
  $('p').each((_, el) => {
    const $p = $(el)
    if (
      !textOf($p) &&
      !$p.find('img, figure, .katex, .r-math-inline, iframe, video, audio, svg').length
    )
      $p.remove()
  })
}

/** Runs every block conversion on an already parsed fragment. */
export function transformEditorBlocksOn($: CheerioAPI): void {
  normalizeLegacyMarkup($)
  removeEditorArtifacts($)
  transformCharts($)
  transformLinkPreviews($)
  transformCallouts($)
  transformToggles($)
  transformColumns($)
  transformTaskLists($)
  bundleExerciseSequences($)
  transformCodeBlocks($)
  wrapTables($)
  transformImages($)
  hardenLinks($)
  removeEmptyParagraphs($)
}
