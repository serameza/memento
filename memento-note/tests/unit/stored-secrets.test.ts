import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, any>
const db = vi.hoisted(() => ({ config: [] as Row[], settings: [] as Row[], accounts: [] as Row[] }))

vi.mock('@/lib/prisma', () => {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const prisma = {
    systemConfig: {
      findMany: async () => db.config.map((row) => ({ ...row })),
      updateMany: async ({ where, data }: Row) => {
        const rows = db.config.filter((r) => r.key === where.key && r.value === where.value)
        rows.forEach((r) => Object.assign(r, data))
        return { count: rows.length }
      },
      upsert: ({ where, update, create }: Row) => {
        const row = db.config.find((r) => r.key === where.key)
        if (row) Object.assign(row, update)
        else db.config.push({ ...create })
      },
    },
    userAISettings: {
      findMany: async () => db.settings.filter((r) => r.integrationTokens !== null),
      findUnique: async ({ where }: Row) => db.settings.find((r) => r.userId === where.userId),
      updateMany: async ({ where, data }: Row) => {
        const rows = db.settings.filter(
          (r) =>
            r.userId === where.userId && same(r.integrationTokens, where.integrationTokens.equals),
        )
        rows.forEach((r) => Object.assign(r, data))
        return { count: rows.length }
      },
      upsert: async ({ where, update, create }: Row) => {
        const row = db.settings.find((r) => r.userId === where.userId)
        if (row) Object.assign(row, update)
        else db.settings.push({ ...create })
      },
    },
    account: {
      updateMany: async ({ data }: Row) => {
        db.accounts.forEach((r) => Object.assign(r, data))
        return { count: db.accounts.length }
      },
    },
    $transaction: async (operations: unknown[]) => operations,
  }
  return { default: prisma, prisma }
})
const session = vi.hoisted(() => ({ role: 'ADMIN' }))
vi.mock('@/auth', () => ({ auth: async () => ({ user: { id: 'admin', role: session.role } }) }))
vi.mock('@/lib/mail', () => ({ sendEmail: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import { getAdminConfig, updateSystemConfig } from '@/app/actions/admin-settings'
import { getSystemConfig, isSecretConfigKey } from '@/lib/config'
import { isSealed, openSecret, sealSecret } from '@/lib/crypto'
import { readIntegrationMeta, writeIntegrationMeta } from '@/lib/integrations/integration-tokens'
import { sealStoredSecrets } from '@/lib/seal-stored-secrets'

const stored = (key: string) => db.config.find((r) => r.key === key)?.value
const dump = () => JSON.stringify(db)

beforeEach(() => {
  db.config = []
  db.settings = []
  db.accounts = []
  session.role = 'ADMIN'
  vi.stubEnv('MASTER_ENCRYPTION_KEY', 'k'.repeat(32))
  vi.stubEnv('OPENAI_API_KEY', '')
})
afterEach(() => vi.unstubAllEnvs())

describe('sealed secrets', () => {
  it('round-trips, never twice the same text, and only for the place it was saved for', async () => {
    const sealed = await sealSecret('sk-secret', 'a')
    expect(sealed).not.toContain('sk-secret')
    expect(sealed).not.toBe(await sealSecret('sk-secret', 'a'))
    expect(await openSecret(sealed, 'a')).toBe('sk-secret')
    await expect(openSecret(sealed, 'b')).rejects.toThrow()
  })

  it('refuses a value that was tampered with, or another key', async () => {
    const sealed = await sealSecret('sk-secret', 'a')
    const flipped = sealed.slice(0, -4) + (sealed.endsWith('AAAA') ? 'BBBB' : 'AAAA')
    await expect(openSecret(flipped, 'a')).rejects.toThrow()
    vi.stubEnv('MASTER_ENCRYPTION_KEY', 'z'.repeat(32))
    await expect(openSecret(sealed, 'a')).rejects.toThrow()
  })
})

describe('settings of the server', () => {
  it('tells keys and passwords from the other settings', () => {
    for (const key of ['OPENAI_API_KEY', 'GLM_API_KEY', 'SMTP_PASS', 'JINA_API_KEY'])
      expect(isSecretConfigKey(key)).toBe(true)
    for (const key of ['SMTP_USER', 'AI_MODEL_CHAT', 'ALLOW_REGISTRATION', 'mcp_key_1'])
      expect(isSecretConfigKey(key)).toBe(false)
  })

  it('encrypts what the administrator saves, and the server still reads it', async () => {
    await updateSystemConfig({ OPENAI_API_KEY: 'sk-1', SMTP_PASS: 'pa55', SMTP_HOST: 'mail' })
    expect(dump()).not.toMatch(/sk-1|pa55/)
    expect(stored('SMTP_HOST')).toBe('mail')
    expect(await getSystemConfig()).toMatchObject({ OPENAI_API_KEY: 'sk-1', SMTP_PASS: 'pa55' })
  })

  it('sends the page the names of the saved secrets, never their values', async () => {
    await updateSystemConfig({ OPENAI_API_KEY: 'sk-1', SMTP_HOST: 'mail' })
    db.config.push({ key: 'mcp_key_1', value: '{"keyHash":"abc"}' })
    const page = await getAdminConfig()
    expect(page.savedSecrets).toContain('OPENAI_API_KEY')
    expect(page.settings.SMTP_HOST).toBe('mail')
    expect(JSON.stringify(page)).not.toMatch(/sk-1|enc:v1|keyHash/)
  })

  it('answers administrators only', async () => {
    session.role = 'USER'
    await expect(getAdminConfig()).rejects.toThrow('Unauthorized')
    await expect(updateSystemConfig({ SMTP_HOST: 'x' })).rejects.toThrow('Unauthorized')
  })

  it('refuses to save a secret in clear when the server has no key', async () => {
    vi.stubEnv('MASTER_ENCRYPTION_KEY', '')
    vi.stubEnv('NODE_ENV', 'production')
    expect(await updateSystemConfig({ OPENAI_API_KEY: 'sk-1' })).toEqual({
      error: 'ENCRYPTION_KEY_MISSING',
    })
    expect(db.config).toEqual([])
  })

  it('ignores a secret it cannot decrypt instead of failing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await updateSystemConfig({ SMTP_PASS: 'pa55', SMTP_HOST: 'mail' })
    vi.stubEnv('MASTER_ENCRYPTION_KEY', 'z'.repeat(32))
    const config = await getSystemConfig()
    expect(config.SMTP_HOST).toBe('mail')
    expect(config.SMTP_PASS).not.toContain('enc:')
  })
})

describe('values saved before 1.2.2', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    db.config = [
      { key: 'OPENAI_API_KEY', value: 'sk-old' },
      { key: 'AI_MODEL_CHAT', value: 'gpt' },
    ]
    db.settings = [
      { userId: 'u1', integrationTokens: '{"gmailAccessToken":"ya29-old"}' },
      { userId: 'u2', integrationTokens: { readwiseToken: 'rw-old' } },
      { userId: 'u3', integrationTokens: null },
    ]
    db.accounts = [{ access_token: 'ya29-login', refresh_token: null, id_token: 'jwt-login' }]
  })

  it('stay readable, and are encrypted at the next start', async () => {
    expect((await getSystemConfig()).OPENAI_API_KEY).toBe('sk-old')
    await sealStoredSecrets()
    expect(dump()).not.toMatch(/sk-old|ya29|rw-old|jwt-login/)
    expect(stored('AI_MODEL_CHAT')).toBe('gpt')
    expect((await getSystemConfig()).OPENAI_API_KEY).toBe('sk-old')
    expect(await readIntegrationMeta('u1')).toEqual({ gmailAccessToken: 'ya29-old' })
    expect(await readIntegrationMeta('u2')).toEqual({ readwiseToken: 'rw-old' })
    expect(db.settings[2].integrationTokens).toBeNull()
  })

  it('are encrypted once: a second start changes nothing', async () => {
    await sealStoredSecrets()
    const first = dump()
    await sealStoredSecrets()
    expect(dump()).toBe(first)
  })

  it('are left alone when the server has no key', async () => {
    const before = dump()
    vi.stubEnv('MASTER_ENCRYPTION_KEY', '')
    vi.stubEnv('NODE_ENV', 'production')
    await sealStoredSecrets()
    expect(dump()).toBe(before)
  })
})

describe('integration tokens', () => {
  it('are encrypted for their owner', async () => {
    await writeIntegrationMeta('u1', { gmailAccessToken: 'ya29-new' })
    expect(isSealed(db.settings[0].integrationTokens)).toBe(true)
    expect(await readIntegrationMeta('u1')).toEqual({ gmailAccessToken: 'ya29-new' })
    db.settings.push({ userId: 'u2', integrationTokens: db.settings[0].integrationTokens })
    expect(await readIntegrationMeta('u2')).toEqual({})
  })
})
