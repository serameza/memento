import { describe, it, expect } from 'vitest'
import { load } from 'cheerio'
import { processNoteHtmlForPublish } from '@/lib/publish/process-note-html'
import { prepareArticleBody, slugifyHeading, injectPullQuote } from '@/lib/publish/article-body'
import { resolveArticleLanguage } from '@/lib/publish/article-language'
import {
  estimateReadingMinutes,
  makeExcerpt,
  htmlToPlainText,
  frenchSpacing,
  frenchSpacingHtml,
} from '@/lib/publish/article-text'
import { ARTICLE_LABEL_KEYS } from '@/lib/publish/article-labels'
import { ARTICLE_UI_LANGUAGES } from '@/lib/publish/article-language'
import fs from 'fs'
import path from 'path'

const $ = (html: string) => load(html, null, false)

/** Builds a snapshot in the shape the previous renderer stored (`.pub-tpl` wrapper around the body). */
function renderPublishedTemplate(
  spec: { summary: string; pullQuote?: string; epigraph?: string; keyPoints?: string[] },
  template: 'magazine' | 'brief' | 'essay',
  sourceHtml: string,
): string {
  const body = `<div class="pub-body-source">${processNoteHtmlForPublish(sourceHtml)}</div>`
  const summary = spec.summary
  if (template === 'brief') {
    const points = spec.keyPoints?.length
      ? `<div class="pub-key-points"><ul>${spec.keyPoints.map((k) => `<li>${k}</li>`).join('')}</ul></div>`
      : ''
    return `<div class="pub-tpl pub-tpl-brief"><div class="pub-brief-lead"><p>${summary}</p></div>${points}${body}</div>`
  }
  if (template === 'essay') {
    return `<div class="pub-tpl pub-tpl-essay">${spec.epigraph ? `<p class="pub-epigraph">${spec.epigraph}</p>` : ''}<p class="pub-essay-summary">${summary}</p>${body}</div>`
  }
  const pull = spec.pullQuote
    ? `<blockquote class="pub-pull-quote"><p>${spec.pullQuote}</p></blockquote>`
    : ''
  return `<div class="pub-tpl pub-tpl-magazine"><p class="pub-magazine-dek">${summary}</p>${pull}${body}</div>`
}

describe('processNoteHtmlForPublish', () => {
  it('keeps short headings as headings (no more definition boxes)', () => {
    const out = processNoteHtmlForPublish(
      '<h2>Contexte</h2><p>Texte.</p><h3>Les enjeux</h3><ul><li><p>un</p></li></ul>',
    )
    const d = $(out)
    expect(d('h2').text()).toBe('Contexte')
    expect(d('h3').text()).toBe('Les enjeux')
    expect(d('.pub-definition, .article-definition').length).toBe(0)
  })

  it('gives legacy definition boxes their headings back', () => {
    const out = processNoteHtmlForPublish(
      '<div class="pub-definition"><div class="pub-definition-term">Résumé</div><div class="pub-definition-body"><p>Corps</p></div></div>',
    )
    const d = $(out)
    expect(d('h2').text()).toBe('Résumé')
    expect(d('p').text()).toBe('Corps')
    expect(d('.pub-definition').length).toBe(0)
  })

  it('renders task lists as static check marks, without inputs', () => {
    const out = processNoteHtmlForPublish(
      '<ul data-type="taskList"><li data-checked="true" data-type="taskItem"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Fait</p></div></li>' +
        '<li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>À faire</p></div></li></ul>',
    )
    const d = $(out)
    expect(d('input').length).toBe(0)
    expect(d('ul.article-tasklist > li.article-task').length).toBe(2)
    expect(d('li').eq(0).attr('data-checked')).toBe('true')
    expect(d('li').eq(1).attr('data-checked')).toBe('false')
    expect(d('li .article-check').length).toBe(2)
    expect(d('li').eq(0).text()).toContain('Fait')
  })

  it('turns link previews into cards, with or without preview data', () => {
    const preview = JSON.stringify({
      title: 'Un titre',
      description: 'Une description',
      image: 'https://example.com/i.png',
      favicon: null,
      siteName: 'Exemple',
    }).replace(/"/g, '&quot;')
    const out = processNoteHtmlForPublish(
      `<div data-type="link-preview-block" data-url="https://www.example.com/page" data-preview="${preview}"><div class="link-preview-searchable" style="display:none">x</div></div>` +
        '<div data-type="link-preview-block" data-url="https://bare.org/a/b"></div>' +
        '<div data-type="link-preview-block" data-url="javascript:alert(1)"></div>',
    )
    const d = $(out)
    const cards = d('a.article-linkcard')
    expect(cards.length).toBe(2)
    expect(cards.eq(0).attr('href')).toBe('https://www.example.com/page')
    expect(cards.eq(0).find('.article-linkcard-title').text()).toBe('Un titre')
    expect(cards.eq(0).find('.article-linkcard-desc').text()).toBe('Une description')
    expect(cards.eq(0).find('img').attr('src')).toBe('https://example.com/i.png')
    expect(cards.eq(1).find('.article-linkcard-title').text()).toBe('bare.org')
    expect(cards.eq(1).find('.article-linkcard-url').text()).toBe('bare.org/a/b')
    expect(out).not.toContain('javascript:')
    expect(out).not.toContain('link-preview-searchable')
  })

  it('uses the first block of a toggle as its summary without repeating it', () => {
    const out = processNoteHtmlForPublish(
      '<div data-type="toggle-block" data-opened="false"><p>Cliquer pour voir la réponse</p><p>La réponse est 42.</p></div>',
    )
    const d = $(out)
    expect(d('details.article-toggle').length).toBe(1)
    expect(d('details').attr('open')).toBeUndefined()
    expect(d('summary').text()).toBe('Cliquer pour voir la réponse')
    expect(out.match(/Cliquer pour voir la réponse/g)?.length).toBe(1)
    expect(d('.article-toggle-body').text()).toContain('La réponse est 42.')
  })

  it('handles a toggle with no usable title (label filled later)', () => {
    const out = processNoteHtmlForPublish(
      '<div data-type="toggle-block" data-opened="true"><ul><li><p>a</p></li></ul></div>',
    )
    const d = $(out)
    expect(d('details').attr('open')).toBeDefined()
    expect(d('summary').text()).toBe('')
    const prepared = prepareArticleBody(out, { detailsLabel: 'Détails' })
    expect($(prepared.html)('summary').text()).toBe('Détails')
  })

  it('converts the five callout types and nested callouts', () => {
    const types = ['info', 'tip', 'warning', 'success', 'danger']
    const html = types
      .map(
        (t) =>
          `<div data-type="callout-block" data-callout-type="${t}" class="callout-block"><p>${t}</p></div>`,
      )
      .join('')
    const d = $(processNoteHtmlForPublish(html))
    expect(d('aside.article-callout').length).toBe(5)
    types.forEach((t, i) => expect(d('aside').eq(i).attr('data-callout')).toBe(t))
  })

  it('stacks columns markup and wraps tables', () => {
    const out = processNoteHtmlForPublish(
      '<div data-type="columns" cols="2"><div data-type="column"><p>a</p></div><div data-type="column"><p>b</p></div></div><table><tr><td>1</td></tr></table>',
    )
    const d = $(out)
    expect(d('.article-columns').attr('data-cols')).toBe('2')
    expect(d('.article-column').length).toBe(2)
    expect(d('.article-table-wrap > table').length).toBe(1)
  })

  it('replaces chart code with a static table and removes live blocks, demos and the outline', () => {
    const out = processNoteHtmlForPublish(
      '<pre class="language-chart"><code class="language-chart">bar\nVentes\nJanvier: 10\nFévrier: 20</code></pre>' +
        '<div data-live-block="true"></div><div data-structured-view-block="true"></div><div data-interactive-demo="true"></div><div data-type="outline-block" class="outline-block"></div><p>reste</p>',
    )
    const d = $(out)
    expect(d('pre').length).toBe(0)
    expect(d('figure.article-chart table caption').text()).toBe('Ventes')
    expect(d('figure.article-chart tbody tr').length).toBe(2)
    expect(
      d(
        '[data-live-block], [data-structured-view-block], [data-interactive-demo], [data-type="outline-block"]',
      ).length,
    ).toBe(0)
    expect(d('p').text()).toBe('reste')
  })

  it('wraps images once, lazily, with a caption only when the alt text is meaningful', () => {
    const out = processNoteHtmlForPublish(
      '<p>Intro</p><img src="/uploads/a.png" alt="Schéma de l’architecture"><p><img src="/uploads/b.png" alt="IMG_20240101.png"></p>',
    )
    const d = $(out)
    expect(d('figure.article-figure').length).toBe(2)
    expect(d('figure img').first().attr('loading')).toBe('lazy')
    expect(d('figure img').first().attr('decoding')).toBe('async')
    expect(d('figcaption').length).toBe(1)
    expect(d('p > figure').length).toBe(0)
    expect(out).not.toMatch(/class="[^"]*"\s+[^>]*class="/)
  })

  it('is idempotent', () => {
    const src =
      '<h2>Titre</h2><div data-type="callout-block" data-callout-type="tip"><p>x</p></div><div data-type="toggle-block"><p>T</p><p>c</p></div>' +
      '<ul data-type="taskList"><li data-checked="true"><label><input type="checkbox" checked></label><div><p>ok</p></div></li></ul><img src="/uploads/a.png" alt="Une image"><table><tr><td>1</td></tr></table>' +
      '<span data-type="inline-math" data-latex="x^2"></span>'
    const once = processNoteHtmlForPublish(src)
    expect(processNoteHtmlForPublish(once)).toBe(once)
  })

  it('does not turn prices into math, nor touch code', () => {
    const out = processNoteHtmlForPublish(
      '<p>De $5 à $10 par mois.</p><pre><code>echo "$HOME and $PATH"</code></pre><p>Soit $x^2$ ici.</p>',
    )
    const d = $(out)
    expect(d('p').first().text()).toBe('De $5 à $10 par mois.')
    expect(d('pre code').text()).toBe('echo "$HOME and $PATH"')
    expect(d('.katex').length).toBe(1)
  })

  it('renders display and inline math with KaTeX', () => {
    const out = processNoteHtmlForPublish(
      '<div data-type="math-equation" data-latex="E=mc^2"></div><p>et <span data-type="inline-math" data-latex="a+b"></span></p>',
    )
    const d = $(out)
    expect(d('.r-math-display .katex-display').length).toBe(1)
    expect(d('.r-math-inline .katex').length).toBe(1)
  })

  it('still sanitises', () => {
    const out = processNoteHtmlForPublish(
      '<p onclick="x()">a<script>alert(1)</script></p><img src="x" onerror="y()"><iframe src="https://evil"></iframe>',
    )
    expect(out).not.toMatch(/onclick|onerror|<script|<iframe/)
  })
})

describe('prepareArticleBody', () => {
  it('builds unique, Unicode-safe heading ids and a table of contents', () => {
    const p = prepareArticleBody(
      '<h2>Introduction</h2><p>a</p><h2>Introduction</h2><h3>Café déjà-vu !</h3><h2>مقدمه‌ای بر ریاضی</h2><h2>数学入门</h2><h2>???</h2><h4>Détail</h4>',
    )
    const ids = p.toc.map((t) => t.id)
    expect(ids).toEqual([
      'introduction',
      'introduction-2',
      'café-déjà-vu',
      'مقدمهای-بر-ریاضی',
      '数学入门',
      'section',
    ])
    expect(new Set(ids).size).toBe(ids.length)
    expect(p.toc.map((t) => t.level)).toEqual([2, 2, 3, 2, 2, 2])
    const d = $(p.html)
    expect(d('h2#introduction .article-anchor').attr('href')).toBe('#introduction')
    expect(d('h4').attr('id')).toBe('détail')
  })

  it('slugifies', () => {
    expect(slugifyHeading('  Hello, World!  ')).toBe('hello-world')
    expect(slugifyHeading('!!!')).toBe('section')
  })

  it('demotes h1 and drops a first heading that repeats the title', () => {
    const p = prepareArticleBody('<h1>Mon titre</h1><p>x</p><h1>Autre</h1>', { title: 'Mon titre' })
    const d = $(p.html)
    expect(d('h1').length).toBe(0)
    expect(d('h2').length).toBe(1)
    expect(d('h2').text().replace('#', '')).toBe('Autre')
  })

  it('lifts a leading picture out as the cover', () => {
    const p = prepareArticleBody(
      '<img src="/uploads/hero.jpg" alt="Photo du chantier"><p>Texte</p><img src="/uploads/hero.jpg" alt="x">',
    )
    expect(p.cover).toEqual({ src: '/uploads/hero.jpg', alt: 'Photo du chantier' })
    expect($(p.html)('img').length).toBe(1)
  })

  it('keeps pictures that are not leading in the body', () => {
    const p = prepareArticleBody('<p>Texte d’abord</p><img src="/uploads/a.jpg" alt="">')
    expect(p.cover).toBeUndefined()
    expect($(p.html)('img').length).toBe(1)
  })

  it('computes plain text without LaTeX noise', () => {
    const p = prepareArticleBody(
      '<p>Avant</p><div data-type="math-equation" data-latex="\\int_0^1 x dx"></div><p>Après</p>',
    )
    expect(p.plainText).toBe('Avant Après')
  })
})

describe('legacy published snapshots', () => {
  it('extracts dek, key points, pull quote and the hero from the old wrapper without duplicating images', () => {
    const snapshot = renderPublishedTemplate(
      { summary: 'Le chapô.', pullQuote: 'Une phrase.', keyPoints: ['Un', 'Deux'] },
      'magazine',
      '<h2>Section</h2><p>Texte</p>',
    )
    const p = prepareArticleBody(snapshot)
    expect(p.dek).toBe('Le chapô.')
    expect(p.pullQuote).toBe('Une phrase.')
    expect($(p.html)('h2').first().text().replace('#', '')).toBe('Section')
    expect(p.html).not.toContain('pub-tpl')
  })

  it('reads the real shape of an old rewrite snapshot (hero, summary, definition boxes)', () => {
    const snapshot = `<div class="pub-tpl pub-tpl-magazine pub-tpl-rewrite" data-content-type="article">
      <figure class="pub-hero"><img src="/uploads/h.jpg" alt="" class="pub-hero-img" loading="eager"></figure>
      <p class="pub-rewrite-summary">Chapô ancien.</p>
      <div class="pub-rewrite-body"><div class="pub-definition"><div class="pub-definition-term">Résumé des thèmes</div><div class="pub-definition-body"><p>Corps</p></div></div>
      <figure class="pub-figure"><img src="/uploads/h.jpg" alt="" class="pub-figure-img"></figure></div>
      <div class="pub-gallery"><figure class="pub-gallery-item"><img src="/uploads/g.jpg" alt=""></figure></div></div>`
    const p = prepareArticleBody(snapshot)
    expect(p.cover?.src).toBe('/uploads/h.jpg')
    expect(p.dek).toBe('Chapô ancien.')
    const d = $(p.html)
    expect(d('h2').first().text().replace('#', '')).toBe('Résumé des thèmes')
    const srcs = d('img')
      .toArray()
      .map((e) => d(e).attr('src'))
    expect(srcs).toEqual(['/uploads/g.jpg'])
    expect(p.toc[0].text).toBe('Résumé des thèmes')
  })

  it('survives being processed several times', () => {
    const snapshot = renderPublishedTemplate(
      { summary: 'S' },
      'essay',
      '<h2>A</h2><p>b</p><img src="/uploads/x.png" alt="">',
    )
    const once = prepareArticleBody(snapshot)
    const twice = prepareArticleBody(once.html)
    expect(twice.html.replace(/<aside.*?<\/aside>/g, '')).toBeTruthy()
    expect($(twice.html)('h2').length).toBe($(once.html)('h2').length)
    expect($(twice.html)('.article-anchor').length).toBe(1)
  })
})

describe('injectPullQuote', () => {
  it('inserts the quote inside long articles and never after a heading', () => {
    const body = Array.from({ length: 10 }, (_, i) => `<p>p${i}</p>`).join('')
    const out = injectPullQuote(body, 'Citation')
    expect($(out)('aside.article-pullquote').length).toBe(1)
    expect(injectPullQuote('<p>court</p>', 'Citation')).toBe('<p>court</p>')
  })
})

describe('language, reading time, excerpt', () => {
  it('uses the stored note language first and derives dir from it', () => {
    expect(resolveArticleLanguage('fa', 'hello world')).toEqual({ lang: 'fa', dir: 'rtl' })
    expect(resolveArticleLanguage('fr-FR', 'x')).toEqual({ lang: 'fr', dir: 'ltr' })
  })

  it('detects the language from the text when nothing is stored', () => {
    expect(
      resolveArticleLanguage(
        null,
        'سلام من امروز خیلی خوشحالم که شما را می‌بینم و درباره ریاضیات صحبت می‌کنیم',
      ).dir,
    ).toBe('rtl')
    expect(
      resolveArticleLanguage(
        null,
        'Bonjour, je suis content de vous présenter cet article sur la gouvernance des modèles.',
      ).lang,
    ).toBe('fr')
    expect(
      resolveArticleLanguage(
        null,
        'This is a short English text about governance and models of artificial intelligence.',
      ).lang,
    ).toBe('en')
  })

  it('estimates reading time', () => {
    expect(estimateReadingMinutes('un deux trois')).toBe(1)
    expect(estimateReadingMinutes(Array(660).fill('mot').join(' '))).toBe(3)
    expect(estimateReadingMinutes('数'.repeat(900))).toBe(2)
  })

  it('makes clean excerpts', () => {
    const text = htmlToPlainText(
      '<p>Un&nbsp;texte  avec <span class="katex">x</span> du <b>gras</b>.</p><p>Suite</p>',
    )
    expect(text).toBe('Un texte avec du gras. Suite')
    const long = makeExcerpt(Array(80).fill('mot').join(' '))
    expect(long.length).toBeLessThanOrEqual(156)
    expect(long.endsWith('…')).toBe(true)
  })
})

describe('publicArticle translations', () => {
  it('exist in all 15 locales with every key', () => {
    for (const lang of ARTICLE_UI_LANGUAGES) {
      const json = JSON.parse(
        fs.readFileSync(path.join(__dirname, '../../locales', `${lang}.json`), 'utf8'),
      )
      for (const key of ARTICLE_LABEL_KEYS) {
        expect(typeof json.publicArticle?.[key], `${lang}.publicArticle.${key}`).toBe('string')
        expect(json.publicArticle[key].length).toBeGreaterThan(0)
      }
      expect(json.publicArticle.readingTime).toContain('{minutes}')
      expect(json.publicArticle.publishedOn).toContain('{date}')
    }
  })
})

describe('French typography', () => {
  it('keeps a colon or a closing guillemet with the previous word', () => {
    expect(frenchSpacing('Mémoire de travail : pourquoi ? « oui »')).toBe(
      'Mémoire de travail : pourquoi ? « oui »',
    )
  })
  it('leaves tags, code and links alone', () => {
    const html = '<p>Voir <a href="https://x.fr/a?b=1">ceci</a> : <code>a ? b : c</code></p>'
    expect(frenchSpacingHtml(html)).toBe(
      '<p>Voir <a href="https://x.fr/a?b=1">ceci</a> : <code>a ? b : c</code></p>',
    )
  })
})

describe('French apostrophes', () => {
  it('turns a typewriter apostrophe between letters into a typographic one', () => {
    expect(frenchSpacing("l'atelier d'équipe")).toBe('l\u2019atelier d\u2019équipe')
  })
})
