import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  users: vi.fn(),
  notes: vi.fn(),
  deleteAccount: vi.fn(),
  uploads: 0,
}))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'accept-language': 'en' }),
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock('@/lib/prisma', () => {
  const prisma = { user: { findMany: db.users }, note: { findMany: db.notes } }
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
import { exampleNotebooks } from '@/lib/demo/example-notes'
import { DEMO_MAX_FILE_MB, DEMO_MAX_FILES, isDemoMode, isDemoOver } from '@/lib/demo/mode'
import { purgeExpiredDemoAccounts } from '@/lib/demo/purge'
import { refuseDemoUpload, refuseInDemo } from '@/lib/demo/restrictions'
import { SUPPORTED_LANGUAGES } from '@/lib/i18n/languages'
import { isMailConfigured, sendEmail } from '@/lib/mail'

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

describe('notes d’exemple', () => {
  it.each(SUPPORTED_LANGUAGES)('sont dix, toutes traduites (%s)', async (language) => {
    const notebooks = await exampleNotebooks(language)
    const notes = notebooks.flatMap((notebook) => notebook.notes)
    expect(notes).toHaveLength(10)
    const ids = new Set(notes.map((note) => note.id))
    expect(ids.size).toBe(10)
    for (const note of notes) {
      expect(note.id).toMatch(/^[0-9a-f]{24}$/)
      expect(note.title).toBeTruthy()
      expect(`${note.title} ${note.content} ${note.labels}`).not.toMatch(/demoNotes\.|undefined/)
      for (const target of note.links) {
        expect(ids).toContain(target)
        expect(note.content).toContain(`openNote=${target}`)
      }
    }
    expect(notebooks.map((notebook) => notebook.name).join()).not.toMatch(/\./)
  })
})
