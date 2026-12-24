import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const KEY_LEN = 32
const IV_LEN = 16
const SALT_LEN = 16
const TAG_LEN = 16

/** Outside production only, so that `npm run dev` works without a key. Never used on a real server. */
const DEVELOPMENT_PASSPHRASE = 'development-only-passphrase-never-for-real-data'

export class MissingEncryptionKeyError extends Error {
  constructor() {
    super('MASTER_ENCRYPTION_KEY must be set (minimum 32 characters)')
    this.name = 'MissingEncryptionKeyError'
  }
}

function getEncryptionPassphrase(): string {
  const master = process.env.MASTER_ENCRYPTION_KEY
  if (master && master.length >= 32) return master
  if (process.env.NODE_ENV === 'production') throw new MissingEncryptionKeyError()
  return DEVELOPMENT_PASSPHRASE
}

/** Whether secrets can be encrypted on this server. */
export function hasEncryptionKey(): boolean {
  try {
    getEncryptionPassphrase()
    return true
  } catch {
    return false
  }
}

async function deriveKey(salt: Buffer, passphrase: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(passphrase, salt, KEY_LEN, (err, key) => {
      if (err) reject(err)
      else resolve(key)
    })
  })
}

export async function encryptApiKey(plaintext: string): Promise<string> {
  const salt = randomBytes(SALT_LEN)
  const iv = randomBytes(IV_LEN)
  const key = await deriveKey(salt, getEncryptionPassphrase())
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([salt, iv, tag, encrypted]).toString('base64')
}

export async function decryptApiKey(payload: string): Promise<string> {
  const buf = Buffer.from(payload, 'base64')
  if (buf.length < SALT_LEN + IV_LEN + TAG_LEN + 1) {
    throw new Error('Invalid encrypted key payload')
  }
  const key = await deriveKey(buf.subarray(0, SALT_LEN), getEncryptionPassphrase())
  const iv = buf.subarray(SALT_LEN, SALT_LEN + IV_LEN)
  const tag = buf.subarray(SALT_LEN + IV_LEN, SALT_LEN + IV_LEN + TAG_LEN)
  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)
  const ciphertext = buf.subarray(SALT_LEN + IV_LEN + TAG_LEN)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}

export function hashApiKey(plaintext: string): string {
  return createHash('sha256').update(plaintext, 'utf8').digest('hex')
}

// ── Secrets of the server and of its integrations ────────────────────────────
// Read on almost every request, so they share one derived key instead of one salt per value.

const SEALED_PREFIX = 'enc:v1:'
const SEALED_SALT = Buffer.from('memento/stored-secrets/v1')
const SEALED_IV_LEN = 12

let sealingKey: { passphrase: string; key: Promise<Buffer> } | null = null

function getSealingKey(): Promise<Buffer> {
  const passphrase = getEncryptionPassphrase()
  if (sealingKey?.passphrase !== passphrase) {
    sealingKey = { passphrase, key: deriveKey(SEALED_SALT, passphrase) }
  }
  return sealingKey.key
}

export function isSealed(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(SEALED_PREFIX)
}

/** Encrypts a secret. `context` says where it is stored: the result cannot be read from elsewhere. */
export async function sealSecret(plaintext: string, context: string): Promise<string> {
  const iv = randomBytes(SEALED_IV_LEN)
  const cipher = createCipheriv(ALGORITHM, await getSealingKey(), iv)
  cipher.setAAD(Buffer.from(context))
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return SEALED_PREFIX + Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64')
}

/** Reads a secret. Values saved before Memento 1.2.2 are not encrypted: they come back unchanged. */
export async function openSecret(stored: string, context: string): Promise<string> {
  if (!isSealed(stored)) return stored
  const buf = Buffer.from(stored.slice(SEALED_PREFIX.length), 'base64')
  const tagEnd = SEALED_IV_LEN + TAG_LEN
  const decipher = createDecipheriv(
    ALGORITHM,
    await getSealingKey(),
    buf.subarray(0, SEALED_IV_LEN),
    { authTagLength: TAG_LEN },
  )
  decipher.setAAD(Buffer.from(context))
  decipher.setAuthTag(buf.subarray(SEALED_IV_LEN, tagEnd))
  return Buffer.concat([decipher.update(buf.subarray(tagEnd)), decipher.final()]).toString('utf8')
}
