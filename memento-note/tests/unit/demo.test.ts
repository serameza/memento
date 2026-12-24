import { existsSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  language: 'fr',
  users: vi.fn(),
  notes: vi.fn(),
  notebooks: vi.fn(),
  firstNotebook: vi.fn(),
  labels: vi.fn(),
  links: vi.fn(),
  deleteAccount: vi.fn(),
  uploads: 0,
}))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'accept-language': 'en' }),
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock('@/lib/prisma', () => {
  const prisma = {
    user: { findMany: db.users },
    note: { findMany: db.notes, findFirst: async () => ({ language: db.language }) },
    notebook: { findMany: db.notebooks, findFirst: db.firstNotebook },
    label: { findMany: db.labels },
    noteLink: { findMany: db.links },
  }
  return { default: prisma, prisma }
})
vi.mock('@/lib/i18n/detect-user-language', () => ({
  detectUserLanguage: async () => 'fr',
  parseAcceptLanguage: () => 'fr',
}))
vi.mock('@/lib/auth/delete-account', () => ({ deleteAccount: db.deleteAccount }))
vi.mock('@/lib/rate-limit', () => ({
  rateLimit: async (_id: string, _name: string, max: number) => ({ allowed: ++db.uploads <= max }),
}))
vi.mock('@/lib/config', () => ({ getSystemConfig: async () => ({ RESEND_API_KEY: 'key' }) }))

import { authConfig } from '@/auth.config'
import { getProviderInstance } from '@/lib/ai/factory'
import { AiNotConfiguredError } from '@/lib/ai/router'
import { isRegistrationOpen } from '@/lib/auth/registration-open'
import { exampleNotes } from '@/lib/demo/example-notes'
import { demoFirstPage } from '@/lib/demo/first-page'
import { DEMO_MAX_FILE_MB, DEMO_MAX_FILES, isDemoMode, isDemoOver } from '@/lib/demo/mode'
import { purgeExpiredDemoAccounts } from '@/lib/demo/purge'
import { refuseDemoUpload, refuseInDemo } from '@/lib/demo/restrictions'
import {
  simulateConnections,
  simulateLabels,
  simulateOrganization,
  simulateTitles,
} from '@/lib/demo/simulated-ai'
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/lib/i18n/languages'
import { isMailConfigured, sendEmail } from '@/lib/mail'
import { countPlainWords, MIN_WORDS_FOR_AUTO_TITLE } from '@/lib/text/plain-text'

const upload = (bytes?: number) =>
  new Request('http://localhost/api/upload', {
    method: 'POST',
    headers: bytes === undefined ? {} : { 'content-length': String(bytes) },
  })

beforeEach(() => {
  vi.clearAllMocks()
  db.uploads = 0
  db.users.mockResolvedValue([])
  db.notes.mockResolvedValue([])
  vi.stubEnv('DEMO_MODE', 'true')
})
afterEach(() => vi.unstubAllEnvs())

describe('mode démo', () => {
  it('ne s’active qu’avec DEMO_MODE=true', () => {
    expect(isDemoMode()).toBe(true)
    for (const value of ['', 'false', '1']) {
      vi.stubEnv('DEMO_MODE', value)
      expect(isDemoMode()).toBe(false)
    }
  })

  it('coupe l’IA, les courriels et les inscriptions', async () => {
    expect(() => getProviderInstance('openai', { OPENAI_API_KEY: 'key' }, 'gpt', 'emb')).toThrow(
      AiNotConfiguredError,
    )
    expect(await isMailConfigured()).toBe(false)
    expect(await sendEmail({ to: 'a@example.com', subject: 's', html: 'h' })).toMatchObject({
      success: false,
    })
    expect(await isRegistrationOpen()).toBe(false)
  })

  it('refuse une fonction absente de la démo, dans la langue du visiteur', async () => {
    const answer = await refuseInDemo()
    expect(answer?.status).toBe(403)
    expect(await answer?.json()).toMatchObject({
      errorKey: 'demo.unavailable',
      error: expect.stringContaining('démo'),
    })
  })

  it('limite la taille et le nombre des fichiers', async () => {
    const tooLarge = await refuseDemoUpload(upload((DEMO_MAX_FILE_MB + 1) * 1024 * 1024), 'u')
    expect(tooLarge?.status).toBe(413)
    expect((await tooLarge?.json()).error).toContain(String(DEMO_MAX_FILE_MB))
    expect((await refuseDemoUpload(upload(), 'u'))?.status).toBe(413)
    // Refused files do not count.
    for (let i = 0; i < DEMO_MAX_FILES; i++)
      expect(await refuseDemoUpload(upload(1000), 'u')).toBeNull()
    expect((await refuseDemoUpload(upload(1000), 'u'))?.status).toBe(429)
  })

  it('ne change rien sur un serveur ordinaire', async () => {
    vi.stubEnv('DEMO_MODE', '')
    expect(await refuseInDemo()).toBeNull()
    expect(await refuseDemoUpload(upload(50 * 1024 * 1024), 'u')).toBeNull()
    expect(await isMailConfigured()).toBe(true)
    expect(await isRegistrationOpen()).toBe(true)
  })
})

describe('fin d’un compte de démo', () => {
  it('ferme la session en même temps que le compte', async () => {
    const jwt = (token: object) => authConfig.callbacks.jwt({ token, user: undefined } as never)
    expect(isDemoOver(undefined)).toBe(false)
    expect(await jwt({ sub: 'u' })).toMatchObject({ sub: 'u' })
    expect(await jwt({ sub: 'u', demoExpiresAt: Date.now() + 1000 })).toMatchObject({ sub: 'u' })
    expect(await jwt({ sub: 'u', demoExpiresAt: Date.now() - 1 })).toBeNull()
  })

  it('n’efface que des comptes qui ont une date de fin dépassée', async () => {
    vi.stubEnv('DEMO_MODE', '')
    const now = new Date('2027-01-15T12:00:00Z')
    db.users.mockResolvedValue([{ id: 'a' }, { id: 'b' }])
    db.deleteAccount.mockRejectedValueOnce(new Error('no database'))
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    expect(await purgeExpiredDemoAccounts(now)).toEqual({ deleted: 1, failed: 1 })
    expect(db.users.mock.calls[0][0].where).toEqual({ demoExpiresAt: { not: null, lte: now } })
    expect(db.deleteAccount.mock.calls.flat()).toEqual(['a', 'b'])
  })
})

/** The account of a visitor, as create-account.ts writes it. */
async function openAccount(language: SupportedLanguage) {
  db.language = language
  const { notebooks, inbox } = await exampleNotes(language)
  const createdAt = new Date()
  const row = (note: (typeof inbox)[number], notebookId: string | null) => ({
    ...note,
    labels: JSON.stringify(note.labels),
    notebookId,
    createdAt,
  })
  db.notebooks.mockResolvedValue(notebooks.map((notebook) => ({ ...notebook, id: notebook.name })))
  db.notes.mockResolvedValue([
    ...inbox.map((note) => row(note, null)),
    ...notebooks.flatMap(({ name, notes }) => notes.map((note) => row(note, name))),
  ])
  db.labels.mockResolvedValue(
    [...new Set(notebooks.flatMap(({ notes }) => notes.flatMap((note) => note.labels)))].map(
      (name) => ({ name }),
    ),
  )
  db.links.mockResolvedValue([])
  return { notebooks, inbox }
}

describe('notes d’exemple', () => {
  it.each(SUPPORTED_LANGUAGES)('sont complètes et traduites (%s)', async (language) => {
    const { notebooks, inbox } = await exampleNotes(language)
    const filed = notebooks.flatMap((notebook) => notebook.notes)
    const notes = [...filed, ...inbox]
    const ids = new Set(notes.map((note) => note.id))
    expect(ids.size).toBe(notes.length)
    expect(filed.every((note) => note.title)).toBe(true)
    expect(new Set(notebooks.map((notebook) => notebook.view))).toEqual(
      new Set(['list', 'grid', 'kanban']),
    )
    expect(JSON.stringify({ notebooks, inbox })).not.toMatch(
      /demoNotes\.|structuredViews\.|undefined/,
    )
    for (const note of notes) {
      expect(note.id).toMatch(/^[0-9a-f]{24}$/)
      for (const target of note.links) {
        expect(ids).toContain(target)
        expect(note.content).toContain(`openNote=${target}`)
      }
    }
    for (const { status, notes } of notebooks) {
      for (const note of notes)
        if (note.column !== undefined) expect(status?.options[note.column]).toBeTruthy()
    }
  })

  it('ont des images qui existent', async () => {
    const texts = JSON.stringify(await exampleNotes('fr'))
    const images = texts.match(/\/demo\/[\w-]+\.webp/g) ?? []
    expect(images.length).toBeGreaterThan(5)
    for (const image of images) expect(existsSync(`public${image}`), image).toBe(true)
  })

  it.each(SUPPORTED_LANGUAGES)('se voient sur la page d’arrivée (%s)', (language) => {
    for (const screen of ['', '-phone'])
      expect(existsSync(`public/demo/welcome/${language}${screen}.webp`), screen).toBe(true)
  })

  it('s’ouvrent sur un carnet où chaque note a une photo', async () => {
    const { notebooks } = await exampleNotes('fr')
    const first = notebooks.find((notebook) => notebook.view === 'grid')
    expect(first?.notes.length).toBeGreaterThan(2)
    expect(first?.notes.every((note) => note.image)).toBe(true)

    db.firstNotebook.mockResolvedValueOnce({ id: 'n1' })
    expect(await demoFirstPage('u')).toBe('/home?notebook=n1')
    expect(db.firstNotebook.mock.calls[0][0].where).toMatchObject({ userId: 'u', viewMode: 'grid' })
    db.firstNotebook.mockResolvedValueOnce(null)
    expect(await demoFirstPage('u')).toBeUndefined()
    vi.stubEnv('DEMO_MODE', '')
    expect(await demoFirstPage('u')).toBeUndefined()
    expect(db.firstNotebook).toHaveBeenCalledTimes(2)
  })
})

describe('IA simulée', () => {
  it.each(SUPPORTED_LANGUAGES)('range les notes sans titre (%s)', async (language) => {
    const { notebooks, inbox } = await openAccount(language)
    const known = notebooks.map((notebook) => notebook.name)
    for (const note of inbox) {
      expect(countPlainWords(note.content)).toBeGreaterThanOrEqual(MIN_WORDS_FOR_AUTO_TITLE)
      expect((await simulateTitles(note.content, 'u')).map(({ title }) => title)).toEqual(
        note.suggested?.titles,
      )
      expect((await simulateLabels(note.content, 'u')).map(({ tag }) => tag)).toEqual(
        note.suggested?.labels,
      )
      const related = (await simulateConnections(note.id, 'u')).map(({ note2 }) => note2.title)
      for (const title of note.suggested?.related ?? []) expect(related).toContain(title)
      expect(known).toContain(note.suggested?.notebook)
    }
    const plan = await simulateOrganization('u')
    expect(plan).toMatchObject({ totalNotes: inbox.length, unorganizedNotes: 0 })
    expect(plan.notebooks.map((notebook) => notebook.notebookName).sort()).toEqual(
      inbox.map((note) => note.suggested?.notebook).sort(),
    )
  })

  it('propose un titre et une étiquette pour ce que le visiteur écrit', async () => {
    await openAccount('fr')
    const content =
      '<p>Le vélo de Paul a un pneu crevé, il faut passer chez le réparateur avant samedi.</p>' +
      '<p>Demander aussi le prix d’un porte-bagages pour le vélo.</p>'
    const titles = (await simulateTitles(content, 'u')).map(({ title }) => title)
    expect(titles[0]).toBe('Le vélo de Paul a un pneu crevé')
    expect(new Set(titles).size).toBe(titles.length)
    expect(await simulateLabels(content, 'u')).toEqual([
      { tag: 'vélo', confidence: 70, isNewLabel: true },
    ])
    expect(await simulateTitles('<p></p>', 'u')).toEqual([])
    expect(await simulateLabels('<p></p>', 'u')).toEqual([])
  })
})
