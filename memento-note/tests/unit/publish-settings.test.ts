import { describe, it, expect } from 'vitest'
import { load } from 'cheerio'
import {
  parsePublishedMeta,
  serializePublishedMeta,
  META_LIMITS,
} from '@/lib/publish/published-meta'
import { validateSlug, normalizeSlugInput } from '@/lib/publish/slug'
import { extractNoteImages } from '@/lib/publish/note-images'
import { prepareArticleBody } from '@/lib/publish/article-body'
import { buildArticleData } from '@/components/publish/article/build-article-data'
import { buildArticleMetadata } from '@/lib/publish/article-metadata'
import { isListedInSitemap, publishedSitemapEntries } from '@/lib/seo/published-sitemap'
import { parsePublishSuggestion } from '@/lib/ai/publish-suggest'
import { parseArticleDraft, looksLikeArticle } from '@/lib/ai/article-draft'

const $ = (html: string) => load(html, null, false)

describe('parsePublishedMeta', () => {
  it('returns an empty object for junk', () => {
    for (const junk of [null, undefined, 42, 'nope', [], [1, 2], true, '{"dek":', {}]) {
      expect(parsePublishedMeta(junk)).toEqual({})
    }
  })

  it('keeps well-formed fields and drops the rest', () => {
    const meta = parsePublishedMeta({
      dek: '  Un chapô  ',
      seoTitle: 'T',
      seoDescription: 'D',
      cover: '/uploads/a.jpg',
      indexable: true,
      extra: 'x',
      other: 3,
    })
    expect(meta).toEqual({
      dek: 'Un chapô',
      seoTitle: 'T',
      seoDescription: 'D',
      cover: '/uploads/a.jpg',
      indexable: true,
    })
  })

  it('drops badly typed values', () => {
    expect(parsePublishedMeta({ dek: 5, seoTitle: {}, cover: 12, indexable: 'yes' })).toEqual({})
    expect(parsePublishedMeta({ dek: '   ', cover: '' })).toEqual({})
  })

  it('cuts texts at their limit and strips control characters', () => {
    const meta = parsePublishedMeta({
      dek: 'a'.repeat(500),
      seoTitle: 'b'.repeat(200),
      seoDescription: `${'c'.repeat(300)}`,
      seoTitleX: 'x',
    })
    expect(Array.from(meta.dek!).length).toBe(META_LIMITS.dek)
    expect(Array.from(meta.seoTitle!).length).toBe(META_LIMITS.seoTitle)
    expect(Array.from(meta.seoDescription!).length).toBe(META_LIMITS.seoDescription)
    expect(parsePublishedMeta({ dek: 'a\u0000b\n\nc' }).dek).toBe('ab c')
  })

  it('accepts a JSON string', () => {
    expect(parsePublishedMeta('{"indexable":true,"cover":"none"}')).toEqual({
      indexable: true,
      cover: 'none',
    })
  })

  it('serializes empty settings as null', () => {
    expect(serializePublishedMeta({})).toBeNull()
    expect(serializePublishedMeta({ dek: '' })).toBeNull()
    expect(serializePublishedMeta({ dek: 'x', indexable: false })).toEqual({
      dek: 'x',
      indexable: false,
    })
  })
})

describe('slug validation', () => {
  it('accepts lowercase words with hyphens, 3 to 80 characters', () => {
    expect(validateSlug('mon-article-2026')).toEqual({ ok: true, slug: 'mon-article-2026' })
    expect(validateSlug('abc')).toEqual({ ok: true, slug: 'abc' })
    expect(validateSlug('a'.repeat(80)).ok).toBe(true)
  })

  it('rejects the wrong shapes', () => {
    expect(validateSlug('ab')).toEqual({ ok: false, reason: 'tooShort' })
    expect(validateSlug('a'.repeat(81))).toEqual({ ok: false, reason: 'tooLong' })
    for (const bad of [
      'Mon-Article',
      'mon article',
      '-debut',
      'fin-',
      'double--tiret',
      'é-accent',
      'a/b',
      '../x',
      'a_b',
      'a.b',
    ]) {
      expect(validateSlug(bad)).toEqual({ ok: false, reason: 'invalid' })
    }
    expect(validateSlug('')).toEqual({ ok: false, reason: 'empty' })
    expect(validateSlug(undefined)).toEqual({ ok: false, reason: 'empty' })
    expect(validateSlug(12)).toEqual({ ok: false, reason: 'empty' })
  })

  it('rejects reserved words', () => {
    for (const word of ['preview', 'report', 'api', 'admin']) {
      expect(validateSlug(word)).toEqual({ ok: false, reason: 'reserved' })
    }
  })

  it('normalizes what the user types', () => {
    expect(normalizeSlugInput('Mon Été_2026!')).toBe('mon-ete-2026')
    expect(normalizeSlugInput('a  --  b')).toBe('a-b')
  })
})

const IMG_A = '/uploads/notes/a.jpg'
const IMG_B = '/uploads/notes/b.jpg'

describe('note images', () => {
  it('lists the images of a note, once each, with a meaningful alt only', () => {
    const images = extractNoteImages(
      `<img src="${IMG_A}" alt="IMG_2024.png"><p>x</p><img src="${IMG_B}" alt="Un graphique des ventes"><img src="${IMG_A}"><img src="data:image/png;base64,AAA">`,
    )
    expect(images).toEqual([
      { src: IMG_A, alt: '' },
      { src: IMG_B, alt: 'Un graphique des ventes' },
    ])
  })
})

describe('cover choice', () => {
  const html = `<img src="${IMG_A}" alt="Première image du dossier"><p>Intro</p><h2>Partie</h2><p>Texte</p><img src="${IMG_B}" alt="Seconde image du dossier"><p>Fin</p>`

  it('auto: the leading picture becomes the cover', () => {
    const p = prepareArticleBody(html)
    expect(p.cover?.src).toBe(IMG_A)
    expect(
      $(p.html)('img')
        .toArray()
        .map((e) => $(p.html)(e).attr('src')),
    ).toEqual([IMG_B])
  })

  it('none: no cover, the leading picture stays in the body', () => {
    const p = prepareArticleBody(html, { cover: 'none' })
    expect(p.cover).toBeUndefined()
    expect(
      $(p.html)('img')
        .toArray()
        .map((e) => $(p.html)(e).attr('src')),
    ).toEqual([IMG_A, IMG_B])
  })

  it('url: that picture is the cover and leaves the body', () => {
    const p = prepareArticleBody(html, { cover: IMG_B })
    expect(p.cover).toEqual({ src: IMG_B, alt: 'Seconde image du dossier' })
    expect(
      $(p.html)('img')
        .toArray()
        .map((e) => $(p.html)(e).attr('src')),
    ).toEqual([IMG_A])
  })

  it('url: a picture that is not in the body still becomes the cover; a forbidden source is ignored', () => {
    expect(prepareArticleBody('<p>x</p>', { cover: '/uploads/notes/z.jpg' }).cover?.src).toBe(
      '/uploads/notes/z.jpg',
    )
    expect(prepareArticleBody('<p>x</p>', { cover: 'javascript:alert(1)' }).cover).toBeUndefined()
  })

  it('does not leave an empty paragraph behind', () => {
    const p = prepareArticleBody(`<p>Texte</p><p><img src="${IMG_B}" alt=""></p><p>Suite</p>`, {
      cover: IMG_B,
    })
    expect(
      $(p.html)('p')
        .toArray()
        .every((e) => $(p.html)(e).text().trim() || $(p.html)(e).find('img').length),
    ).toBe(true)
    expect($(p.html)('img').length).toBe(0)
  })
})

describe('buildArticleData with page settings', () => {
  const note = {
    title: 'Titre',
    content: `<img src="${IMG_A}" alt=""><p>${'Un texte assez long pour faire un extrait correct. '.repeat(4)}</p>`,
  }

  it('uses the chapô, the cover choice and the SEO texts from publishedMeta', async () => {
    const data = await buildArticleData(
      {
        ...note,
        publishedMeta: {
          dek: 'Mon chapô',
          cover: 'none',
          seoTitle: 'Titre SEO',
          seoDescription: 'Description SEO',
          indexable: true,
        },
      },
      { slug: 'mon-article' },
    )
    expect(data.dek).toBe('Mon chapô')
    expect(data.coverImage).toBeUndefined()
    expect(data.bodyHtml).toContain(IMG_A)
    expect(data.seoTitle).toBe('Titre SEO')
    expect(data.seoDescription).toBe('Description SEO')
    expect(data.indexable).toBe(true)
  })

  it('defaults: automatic cover, no dek, not indexable', async () => {
    const data = await buildArticleData(note, { slug: 'x-article' })
    expect(data.coverImage?.src).toBe(IMG_A)
    expect(data.dek).toBeUndefined()
    expect(data.indexable).toBe(false)
  })

  it('explicit options.meta replaces the stored one (preview with unsaved settings)', async () => {
    const data = await buildArticleData(
      { ...note, publishedMeta: { dek: 'stocké' } },
      { slug: 'x-article', meta: { dek: 'brouillon' }, theme: 'essay' },
    )
    expect(data.dek).toBe('brouillon')
    expect(data.theme).toBe('essay')
  })

  it('renders the snapshot, not the live note, once published', async () => {
    const data = await buildArticleData(
      {
        title: 'T',
        content: '<p>version brouillon</p>',
        publishedContent: '<p>version publiée</p>',
        updatedAt: new Date(),
      },
      { slug: 'x-article' },
    )
    expect(data.bodyHtml).toContain('version publiée')
    expect(data.bodyHtml).not.toContain('brouillon')
    expect(data.updatedAt).toBeUndefined()
  })

  it('still renders the live note for older pages without a snapshot', async () => {
    const data = await buildArticleData(
      { title: 'T', content: '<p>en direct</p>', publishedContent: null },
      { slug: 'x-article' },
    )
    expect(data.bodyHtml).toContain('en direct')
  })

  it('metadata: noindex unless indexable, SEO texts win', async () => {
    const hidden = buildArticleMetadata(await buildArticleData(note, { slug: 'mon-article' }))
    expect(hidden.robots).toEqual({ index: false, follow: false })
    const listed = buildArticleMetadata(
      await buildArticleData(
        {
          ...note,
          publishedMeta: {
            indexable: true,
            seoTitle: 'Titre SEO',
            seoDescription: 'Description SEO',
          },
        },
        { slug: 'mon-article' },
      ),
    )
    expect(listed.robots).toEqual({ index: true, follow: true })
    expect(listed.title).toEqual({ absolute: 'Titre SEO' })
    expect(listed.description).toBe('Description SEO')
    expect(listed.openGraph?.title).toBe('Titre SEO')
  })
})

describe('sitemap filter', () => {
  const base = {
    publicSlug: 'a-b-c',
    isPublic: true,
    trashedAt: null,
    publishedAt: new Date('2026-01-02'),
    publishedMeta: { indexable: true },
  }

  it('lists only public, untrashed, indexable pages with a slug', () => {
    expect(isListedInSitemap(base)).toBe(true)
    expect(isListedInSitemap({ ...base, publishedMeta: {} })).toBe(false)
    expect(isListedInSitemap({ ...base, publishedMeta: null })).toBe(false)
    expect(isListedInSitemap({ ...base, publishedMeta: { indexable: false } })).toBe(false)
    expect(isListedInSitemap({ ...base, isPublic: false })).toBe(false)
    expect(isListedInSitemap({ ...base, trashedAt: new Date() })).toBe(false)
    expect(isListedInSitemap({ ...base, publicSlug: null })).toBe(false)
    expect(isListedInSitemap({ ...base, publishedTemplate: 'interactive-page' })).toBe(false)
  })

  it('builds absolute URLs with lastModified = publishedAt', () => {
    const [entry] = publishedSitemapEntries([
      base,
      { ...base, publicSlug: 'hidden', publishedMeta: {} },
    ])
    expect(entry!.url).toBe('http://localhost:3000/p/a-b-c')
    expect(entry!.lastModified).toEqual(new Date('2026-01-02'))
    expect(
      publishedSitemapEntries([base, { ...base, publicSlug: 'hidden', publishedMeta: {} }]),
    ).toHaveLength(1)
  })
})

describe('AI answers', () => {
  it('parses and bounds the publish suggestion', () => {
    const raw =
      '```json\n' +
      JSON.stringify({
        dek: 'Une phrase. '.repeat(40),
        seoTitle: 'T'.repeat(90),
        seoDescription: 'D'.repeat(300),
      }) +
      '\n```'
    const s = parsePublishSuggestion(raw)!
    expect(Array.from(s.dek).length).toBeLessThanOrEqual(300)
    expect(Array.from(s.seoTitle).length).toBeLessThanOrEqual(60)
    expect(Array.from(s.seoDescription).length).toBeLessThanOrEqual(155)
    expect(parsePublishSuggestion('not json')).toBeNull()
    expect(parsePublishSuggestion('{"dek":""}')).toBeNull()
  })

  it('splits an article draft into title, chapô and body', () => {
    const raw =
      '# Un titre clair\nDEK: Le chapô de l’article.\n\nIntroduction.\n\n## Une\n\nTexte.\n\n## Deux\n\nTexte.'
    const d = parseArticleDraft(raw)
    expect(d.title).toBe('Un titre clair')
    expect(d.dek).toBe('Le chapô de l’article.')
    expect(d.markdown.startsWith('Introduction.')).toBe(true)
    expect(looksLikeArticle(d)).toBe(true)
    const noDek = parseArticleDraft('# T\n\nIntro\n\n## A\n\nx\n\n## B\n\ny', 'Repli')
    expect(noDek.dek).toBe('')
    expect(parseArticleDraft('Intro seule', 'Repli').title).toBe('Repli')
    expect(looksLikeArticle(parseArticleDraft('Intro seule'))).toBe(false)
  })
})
