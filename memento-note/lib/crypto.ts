import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const KEY_LEN = 32
const IV_LEN = 16
const SALT_LEN = 16
const TAG_LEN = 16

/**
 * Former hard-coded fallback key. It is public (it was in the source), so it is only kept
 * to DECRYPT values written before MASTER_ENCRYPTION_KEY was configured.
 * Re-encrypt them with `npx tsx scripts/reencrypt-api-keys.ts`.
 */
const LEGACY_FALLBACK_PASSPHRASE = 'development-only-passphrase-never-for-real-data'

function getConfiguredPassphrase(): string | null {
  const master = process.env.MASTER_ENCRYPTION_KEY
  return master && master.length >= 32 ? master : null
}

/** Passphrase for new ciphertexts: the configured key, required in production. */
function getEncryptionPassphrase(): string {
  const master = getConfiguredPassphrase()
  if (master) return master
  if (process.env.NODE_ENV === 'production') {
    throw new Error('MASTER_ENCRYPTION_KEY must be set (minimum 32 characters)')
  }
  console.warn(
    '[crypto] WARNING: MASTER_ENCRYPTION_KEY is not set or is too short. Using development fallback key.',
  )
  return LEGACY_FALLBACK_PASSPHRASE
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

function decryptWithPassphrase(buf: Buffer, key: Buffer): string {
  const iv = buf.subarray(SALT_LEN, SALT_LEN + IV_LEN)
  const tag = buf.subarray(SALT_LEN + IV_LEN, SALT_LEN + IV_LEN + TAG_LEN)
  const ciphertext = buf.subarray(SALT_LEN + IV_LEN + TAG_LEN)
  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}

/** Decrypts with the configured key, then with the legacy fallback key (pre-rotation values). */
export async function decryptApiKey(payload: string): Promise<string> {
  const { plaintext } = await decryptApiKeyWithSource(payload)
  return plaintext
}

async function decryptApiKeyWithSource(
  payload: string,
): Promise<{ plaintext: string; usedLegacyKey: boolean }> {
  const buf = Buffer.from(payload, 'base64')
  if (buf.length < SALT_LEN + IV_LEN + TAG_LEN + 1) {
    throw new Error('Invalid encrypted key payload')
  }
  const salt = buf.subarray(0, SALT_LEN)
  const configured = getConfiguredPassphrase()
  if (configured) {
    try {
      return {
        plaintext: decryptWithPassphrase(buf, await deriveKey(salt, configured)),
        usedLegacyKey: false,
      }
    } catch {
      // fall through to the legacy key
    }
  }
  return {
    plaintext: decryptWithPassphrase(buf, await deriveKey(salt, LEGACY_FALLBACK_PASSPHRASE)),
    usedLegacyKey: true,
  }
}

export function hashApiKey(plaintext: string): string {
  return createHash('sha256').update(plaintext, 'utf8').digest('hex')
}
