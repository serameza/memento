import { describe, it, expect } from 'vitest'
import {
  SiteSnapshotError,
  buildSiteSnapshot,
  changedSnapshotNoteIds,
  deriveNoteSlug,
  deriveSiteSlug,
  isSnapshotStale,
  uniqueNoteSlug,
} from '@/lib/publish/site-snapshot'
import {
  SITE_DESCRIPTION_MAX,
  SITE_MAX_NOTES,
  cleanSiteDescription,
  isValidNoteSlug,
  parseSiteSnapshot,
} from '@/lib/publish/site-types'
import { buildSiteData, emojiIcon } from '@/lib/publish/site-data'
import { buildSiteModerationBatches } from '@/lib/publish/moderation-flow'
import { isSiteListedInSitemap, siteSitemapEntries } from '@/lib/seo/published-sitemap'
import { buildSiteMetadata } from '@/lib/publish/site-metadata'
import { buildSiteDescribePrompt, parseSiteDescription } from '@/lib/ai/notebook-site-describe'
import { buildArticleMetadata } from '@/lib/publish/article-metadata'
import { buildArticleData } from '@/components/publish/article/build-article-data'

const NOTES = [
  { id: 'n1', title: 'Première note', content: '<p>Contenu un.</p>' },
  { id: 'n2', title: 'Deuxième note', content: '<p>Contenu deux.</p>' },
  { id: 'n3', title: 'Troisième note', content: '<p>Contenu trois.</p>' },
]
const NOW = new Date('2026-11-01T10:00:00Z')

describe('deriveNoteSlug / uniqueNoteSlug', () => {
  it('derives a clean address from the title', () => {
    expect(deriveNoteSlug('Ma première note !')).toBe('ma-premiere-note')
    expect(deriveNoteSlug('  Été 2026 : bilan  ')).toBe('ete-2026-bilan')
  })

  it('falls back to « note » for titles with nothing usable (Persian, empty, reserved words)', () => {
    expect(deriveNoteSlug('')).toBe('note')
    expect(deriveNoteSlug(null)).toBe('note')
    expect(deriveNoteSlug('یادداشت‌برداری هوشمند')).toBe('note')
    expect(deriveNoteSlug('Report')).toBe('note')
  })

  it('cuts long titles at a word boundary within 60 characters', () => {
    const slug = deriveNoteSlug('un titre vraiment très très long '.repeat(6))
    expect(slug.length).toBeLessThanOrEqual(60)
    expect(isValidNoteSlug(slug)).toBe(true)
    expect(slug.endsWith('-')).toBe(false)
  })

  it('numbers duplicates', () => {
    const taken = new Set<string>()
    expect(uniqueNoteSlug('note', taken)).toBe('note')
    expect(uniqueNoteSlug('note', taken)).toBe('note-2')
    expect(uniqueNoteSlug('note', taken)).toBe('note-3')
  })

  it('suggests a site address from the notebook name', () => {
    expect(deriveSiteSlug('Mon Carnet de Voyage')).toBe('mon-carnet-de-voyage')
    expect(deriveSiteSlug('ab')).toBe('carnet')
    expect(deriveSiteSlug('دفترچه')).toBe('carnet')
  })
})

describe('buildSiteSnapshot', () => {
  const base = { notes: NOTES, theme: 'magazine' as const, now: NOW }

  it('keeps the chosen order, not the notebook order', () => {
    const snap = buildSiteSnapshot({ ...base, selectedNoteIds: ['n3', 'n1', 'n2'] })
    expect(snap.notes.map((n) => n.noteId)).toEqual(['n3', 'n1', 'n2'])
    expect(snap.notes.map((n) => n.slug)).toEqual([
      'troisieme-note',
      'premiere-note',
      'deuxieme-note',
    ])
    expect(snap.version).toBe(1)
    expect(snap.theme).toBe('magazine')
  })

  it('only publishes the selected notes, frozen with a hash', () => {
    const snap = buildSiteSnapshot({ ...base, selectedNoteIds: ['n2'] })
    expect(snap.notes).toHaveLength(1)
    expect(snap.notes[0]).toMatchObject({
      noteId: 'n2',
      title: 'Deuxième note',
      content: '<p>Contenu deux.</p>',
      publishedAt: NOW.toISOString(),
    })
    expect(snap.notes[0].sourceHash).toMatch(/^[0-9a-f]{16}$/)
  })

  it('drops repeated ids', () => {
    const snap = buildSiteSnapshot({ ...base, selectedNoteIds: ['n1', 'n1', 'n2'] })
    expect(snap.notes.map((n) => n.noteId)).toEqual(['n1', 'n2'])
  })

  it("refuses notes that are not the notebook's own (foreign, trashed, unknown) instead of skipping them", () => {
    try {
      buildSiteSnapshot({ ...base, selectedNoteIds: ['n1', 'someone-elses-note'] })
      expect.unreachable()
    } catch (err) {
      expect(err).toBeInstanceOf(SiteSnapshotError)
      expect((err as SiteSnapshotError).code).toBe('foreign')
      expect((err as SiteSnapshotError).noteIds).toEqual(['someone-elses-note'])
    }
  })

  it('refuses an empty selection and too many notes', () => {
    expect(() => buildSiteSnapshot({ ...base, selectedNoteIds: [] })).toThrow(SiteSnapshotError)
    const many = Array.from({ length: SITE_MAX_NOTES + 1 }, (_, i) => ({
      id: `x${i}`,
      title: `T${i}`,
      content: '',
    }))
    expect(() =>
      buildSiteSnapshot({ notes: many, selectedNoteIds: many.map((n) => n.id), theme: 'note' }),
    ).toThrowError(/tooMany/)
  })

  it('gives unique addresses to notes with the same title', () => {
    const twins = [
      { id: 'a', title: 'Même titre', content: '' },
      { id: 'b', title: 'Même titre', content: '' },
      { id: 'c', title: '', content: '' },
      { id: 'd', title: '', content: '' },
    ]
    const snap = buildSiteSnapshot({
      notes: twins,
      selectedNoteIds: ['a', 'b', 'c', 'd'],
      theme: 'note',
    })
    expect(snap.notes.map((n) => n.slug)).toEqual(['meme-titre', 'meme-titre-2', 'note', 'note-2'])
  })

  it('keeps the address of a note across updates, even after a rename or a reorder', () => {
    const first = buildSiteSnapshot({ ...base, selectedNoteIds: ['n1', 'n2', 'n3'] })
    const renamed = NOTES.map((n) => (n.id === 'n1' ? { ...n, title: 'Un tout autre titre' } : n))
    const second = buildSiteSnapshot({
      notes: renamed,
      selectedNoteIds: ['n3', 'n2', 'n1'],
      theme: 'essay',
      previous: first,
      now: new Date('2026-12-01T00:00:00Z'),
    })
    const slugOf = (snap: typeof first, id: string) => snap.notes.find((n) => n.noteId === id)!.slug
    for (const id of ['n1', 'n2', 'n3']) expect(slugOf(second, id)).toBe(slugOf(first, id))
    expect(second.theme).toBe('essay')
    // the first publication date of a note is kept
    expect(second.notes.every((n) => n.publishedAt === NOW.toISOString())).toBe(true)
  })

  it('does not let a new note with a similar title take the address of a published one', () => {
    const first = buildSiteSnapshot({
      notes: [{ id: 'old', title: 'Bilan', content: '' }],
      selectedNoteIds: ['old'],
      theme: 'note',
    })
    expect(first.notes[0].slug).toBe('bilan')
    const second = buildSiteSnapshot({
      notes: [
        { id: 'new', title: 'Bilan', content: '' },
        { id: 'old', title: 'Autre', content: '' },
      ],
      selectedNoteIds: ['new', 'old'],
      theme: 'note',
      previous: first,
    })
    expect(second.notes.find((n) => n.noteId === 'old')!.slug).toBe('bilan')
    expect(second.notes.find((n) => n.noteId === 'new')!.slug).toBe('bilan-2')
  })

  it('stores the description (cleaned and bounded) and the indexing choice, off by default', () => {
    const off = buildSiteSnapshot({
      ...base,
      selectedNoteIds: ['n1'],
      description: '  Un   carnet\n de test  ',
    })
    expect(off.description).toBe('Un carnet de test')
    expect(off.indexable).toBe(false)
    const on = buildSiteSnapshot({
      ...base,
      selectedNoteIds: ['n1'],
      indexable: true,
      description: 'x'.repeat(900),
    })
    expect(on.indexable).toBe(true)
    expect(Array.from(on.description)).toHaveLength(SITE_DESCRIPTION_MAX)
    expect(cleanSiteDescription(42)).toBe('')
  })
})

describe('staleness', () => {
  const snapshot = buildSiteSnapshot({
    notes: NOTES,
    selectedNoteIds: ['n1', 'n2'],
    theme: 'note',
    now: NOW,
  })

  it('is up to date when nothing changed', () => {
    expect(isSnapshotStale(snapshot, NOTES)).toBe(false)
  })

  it('a new note in the notebook is NOT a change', () => {
    expect(
      isSnapshotStale(snapshot, [
        ...NOTES,
        { id: 'n4', title: 'Nouvelle', content: '<p>neuve</p>' },
      ]),
    ).toBe(false)
  })

  it('an edit to the content of a selected note is', () => {
    const live = NOTES.map((n) =>
      n.id === 'n2' ? { ...n, content: '<p>Contenu deux, corrigé.</p>' } : n,
    )
    expect(changedSnapshotNoteIds(snapshot, live)).toEqual(['n2'])
    expect(isSnapshotStale(snapshot, live)).toBe(true)
  })

  it('an edit to a note that is not published is not', () => {
    const live = NOTES.map((n) => (n.id === 'n3' ? { ...n, content: '<p>autre</p>' } : n))
    expect(isSnapshotStale(snapshot, live)).toBe(false)
  })

  it('a renamed, trashed or moved selected note is', () => {
    expect(
      isSnapshotStale(
        snapshot,
        NOTES.map((n) => (n.id === 'n1' ? { ...n, title: 'Renommée' } : n)),
      ),
    ).toBe(true)
    expect(
      changedSnapshotNoteIds(
        snapshot,
        NOTES.filter((n) => n.id !== 'n1'),
      ),
    ).toEqual(['n1'])
  })

  it('a missing (null) content equals an empty one', () => {
    const empty = buildSiteSnapshot({
      notes: [{ id: 'e', title: 'Vide', content: null }],
      selectedNoteIds: ['e'],
      theme: 'note',
    })
    expect(isSnapshotStale(empty, [{ id: 'e', title: 'Vide', content: '' }])).toBe(false)
  })
})

describe('parseSiteSnapshot', () => {
  it('returns null for anything that is not a version-1 snapshot (the site then shows the live notes)', () => {
    for (const junk of [
      null,
      undefined,
      3,
      'x',
      [],
      {},
      { version: 2, notes: [] },
      { version: 1 },
      '{"version":',
    ]) {
      expect(parseSiteSnapshot(junk)).toBeNull()
    }
  })

  it('round-trips a built snapshot', () => {
    const snap = buildSiteSnapshot({
      notes: NOTES,
      selectedNoteIds: ['n2', 'n1'],
      theme: 'essay',
      description: 'D',
      indexable: true,
      now: NOW,
    })
    expect(parseSiteSnapshot(JSON.parse(JSON.stringify(snap)))).toEqual(snap)
  })

  it('drops malformed entries, duplicate ids and duplicate or reserved addresses', () => {
    const parsed = parseSiteSnapshot({
      version: 1,
      theme: 'nope',
      description: 5,
      indexable: 'yes',
      notes: [
        { noteId: 'a', slug: 'ok', title: 'A', content: '<p>a</p>', sourceHash: 'h' },
        { noteId: 'a', slug: 'again', title: 'dup id' },
        { noteId: 'b', slug: 'ok', title: 'dup slug' },
        { noteId: 'c', slug: 'report', title: 'reserved' },
        { noteId: 'd', slug: 'Bad Slug', title: 'invalid' },
        { slug: 'x' },
        'junk',
      ],
    })
    expect(parsed?.notes.map((n) => n.noteId)).toEqual(['a'])
    expect(parsed?.theme).toBe('note')
    expect(parsed?.description).toBe('')
    expect(parsed?.indexable).toBe(false)
  })
})

describe('site data', () => {
  it('builds excerpts, reading times and the language most notes are written in', () => {
    const site = buildSiteData({
      slug: 'demo',
      name: ' Mon carnet ',
      icon: 'folder',
      theme: 'magazine',
      author: { name: 'Léa' },
      notes: [
        {
          noteId: 'a',
          slug: 'a',
          title: 'Une note',
          content:
            '<h2>Titre</h2><p>Les notes de réunion s’accumulent plus vite qu’on ne les relit, et un carnet qui les fait remonter change tout.</p>',
          publishedAt: NOW,
        },
        {
          noteId: 'b',
          slug: 'b',
          title: 'Une autre',
          content:
            '<p>Quand on prépare un rendez-vous avec un client, on cherche le contexte avant de chercher les chiffres.</p>',
          publishedAt: NOW,
        },
        {
          noteId: 'c',
          slug: 'c',
          title: 'Another one',
          content:
            '<p>The quick brown fox jumps over the lazy dog while the committee reads the long report in the garden.</p>',
          publishedAt: NOW,
        },
      ],
    })
    expect(site.name).toBe('Mon carnet')
    expect(site.icon).toBeUndefined()
    expect(site.lang).toBe('fr')
    expect(site.dir).toBe('ltr')
    expect(site.entries[0].excerpt).toContain('réunion')
    expect(site.entries[0].readingMinutes).toBeGreaterThanOrEqual(1)
    expect(site.entries[2].lang).toBe('en')
    expect(site.totalMinutes).toBe(site.entries.reduce((s, e) => s + e.readingMinutes, 0))
    expect(site.legacy).toBe(false)
  })

  it('detects a right-to-left site', () => {
    const site = buildSiteData({
      slug: 'fa',
      name: 'دفترچه',
      theme: 'note',
      notes: [
        {
          noteId: 'a',
          slug: 'note',
          title: 'یادداشت‌برداری هوشمند',
          content:
            '<p>یادداشت‌ها وقتی ارزش پیدا می‌کنند که در لحظهٔ درست دوباره به سراغ شما بیایند و کار را ساده کنند.</p>',
          publishedAt: NOW,
        },
      ],
    })
    expect(site.lang).toBe('fa')
    expect(site.dir).toBe('rtl')
  })

  it('only an emoji counts as the icon of a notebook', () => {
    expect(emojiIcon('📚')).toBe('📚')
    expect(emojiIcon('folder')).toBeUndefined()
    expect(emojiIcon(null)).toBeUndefined()
  })
})

describe('moderation batches', () => {
  it('covers every note, in batches the service can read whole', () => {
    const notes = Array.from({ length: 40 }, (_, i) => ({
      title: `Note numéro ${i}`,
      content: `<p>${`mot${i} `.repeat(2000)}</p>`,
    }))
    const batches = buildSiteModerationBatches('Carnet', 'Une description', notes)
    expect(batches.length).toBeGreaterThan(1)
    expect(batches.length).toBeLessThanOrEqual(6)
    for (const b of batches) expect(b.text.length).toBeLessThanOrEqual(12_000)
    const all = batches.map((b) => b.text).join('\n')
    expect(all).toContain('Une description')
    for (let i = 0; i < 40; i++) expect(all).toContain(`Note numéro ${i}`)
    // the start of each note is actually in there
    for (let i = 0; i < 40; i++) expect(all).toContain(`mot${i} `)
  })

  it('stays within six batches even for the largest allowed site', () => {
    const notes = Array.from({ length: SITE_MAX_NOTES }, (_, i) => ({
      title: `Titre ${i} ${'x'.repeat(200)}`,
      content: `<p>${'texte '.repeat(3000)}</p>`,
    }))
    const batches = buildSiteModerationBatches('Carnet', 'Description', notes)
    expect(batches.length).toBeLessThanOrEqual(6)
    for (const b of batches) expect(b.text.length).toBeLessThanOrEqual(12_000)
  })

  it('a long late passage of a single note is sampled, not dropped', () => {
    const body = `<p>${'début '.repeat(2000)}</p><p>${'milieu '.repeat(2000)}</p><p>${'fin '.repeat(2000)}</p>`
    const [batch] = buildSiteModerationBatches('Carnet', '', [{ title: 'Long', content: body }])
    expect(batch.text).toContain('début')
    expect(batch.text).toContain('milieu')
    expect(batch.text).toContain('fin')
  })

  it('one short batch for a small site', () => {
    const batches = buildSiteModerationBatches('Carnet', '', [
      { title: 'A', content: '<p>a</p>' },
      { title: 'B', content: '<p>b</p>' },
    ])
    expect(batches).toHaveLength(1)
  })
})

describe('sitemap', () => {
  const snapshot = (indexable: boolean) =>
    buildSiteSnapshot({
      notes: NOTES,
      selectedNoteIds: ['n1', 'n2'],
      theme: 'note',
      indexable,
      now: NOW,
    })
  const row = (over: Partial<Parameters<typeof isSiteListedInSitemap>[0]> = {}) => ({
    slug: 'mon-site',
    isPublic: true,
    publishedAt: NOW,
    snapshot: snapshot(true),
    notebookTrashedAt: null,
    ...over,
  })

  it('lists an online site that its owner made visible, with the home and every note page', () => {
    const entries = siteSitemapEntries([row()])
    expect(entries.map((e) => new URL(e.url).pathname)).toEqual([
      '/c/mon-site',
      '/c/mon-site/premiere-note',
      '/c/mon-site/deuxieme-note',
    ])
  })

  it('never lists a site that is noindex, offline, in the trash or without snapshot', () => {
    expect(isSiteListedInSitemap(row({ snapshot: snapshot(false) }))).toBe(false)
    expect(isSiteListedInSitemap(row({ isPublic: false }))).toBe(false)
    expect(isSiteListedInSitemap(row({ notebookTrashedAt: NOW }))).toBe(false)
    expect(isSiteListedInSitemap(row({ snapshot: null }))).toBe(false)
    expect(
      siteSitemapEntries([
        row({ snapshot: snapshot(false) }),
        row({ slug: 'autre', isPublic: false }),
      ]),
    ).toEqual([])
  })
})

describe('metadata', () => {
  const site = buildSiteData({
    slug: 'mon-site',
    name: 'Mon site',
    theme: 'note',
    description: 'Ma description',
    notes: [
      {
        noteId: 'a',
        slug: 'une-note',
        title: 'Une note',
        content:
          '<p>Bonjour, ceci est un texte assez long pour être détecté comme du français sans hésitation.</p>',
        publishedAt: NOW,
      },
    ],
  })

  it('home: canonical, description and noindex unless the owner ticked the box', () => {
    const off = buildSiteMetadata(site)
    expect(off.robots).toEqual({ index: false, follow: false })
    expect(off.description).toBe('Ma description')
    expect(String(off.alternates?.canonical)).toMatch(/\/c\/mon-site$/)
    const on = buildSiteMetadata({ ...site, indexable: true })
    expect(on.robots).toEqual({ index: true, follow: true })
  })

  it('note page: its own canonical address, the site name, and noindex by default', async () => {
    const data = await buildArticleData(
      {
        title: 'Une note',
        content: '<p>Bonjour tout le monde, voici un texte.</p>',
        publishedContent: '<p>Bonjour tout le monde, voici un texte.</p>',
        publishedAt: NOW,
      },
      {
        slug: 'une-note',
        theme: 'note',
        meta: { indexable: false },
        canonicalPath: '/c/mon-site/une-note',
        reportUrl: '/c/mon-site/report',
        site: { name: 'Mon site', homePath: '/c/mon-site' },
      },
    )
    const meta = buildArticleMetadata(data)
    expect(String(meta.alternates?.canonical)).toMatch(/\/c\/mon-site\/une-note$/)
    expect(meta.title).toBe('Une note — Mon site')
    expect(meta.robots).toEqual({ index: false, follow: false })
    expect(data.reportUrl).toBe('/c/mon-site/report')
    expect(data.theme).toBe('note')
  })
})

describe('site description (AI)', () => {
  it('the prompt carries the title and the beginning of each note, in order', () => {
    const prompt = buildSiteDescribePrompt('Carnet', [
      { title: 'Alpha', content: '<p>Le début de la note alpha.</p>' },
      { title: '', content: '<p>Sans titre.</p>' },
    ])
    expect(prompt).toContain('Notebook name: Carnet')
    expect(prompt.indexOf('Alpha')).toBeLessThan(prompt.indexOf('(untitled)'))
    expect(prompt).toContain('Le début de la note alpha.')
  })

  it('tells the model which language to write in', () => {
    const fr = {
      title: 'Mémoire',
      content:
        '<p>Les notes de réunion s’accumulent plus vite qu’on ne les relit, et un carnet qui les fait remonter change tout.</p>',
    }
    const en = {
      title: 'Memory',
      content:
        '<p>The quick brown fox jumps over the lazy dog while the committee reads the long report in the garden.</p>',
    }
    expect(buildSiteDescribePrompt('Carnet', [fr, fr, en])).toMatch(
      /^Write the description in French\./,
    )
    expect(buildSiteDescribePrompt('Notebook', [en])).toMatch(/^Write the description in English\./)
  })

  it('cleans the answer and bounds it', () => {
    expect(parseSiteDescription('  « Description : Un carnet sur la mémoire.\n »  ')).toBe(
      'Un carnet sur la mémoire.',
    )
    expect(parseSiteDescription('')).toBe('')
    const long = parseSiteDescription(`${'Une phrase assez longue pour remplir. '.repeat(20)}`)
    expect(Array.from(long).length).toBeLessThanOrEqual(SITE_DESCRIPTION_MAX)
  })
})
