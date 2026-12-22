import { createHmac } from 'crypto'

const TOKEN_TTL_SECONDS = 300

/**
 * Short-lived token for the realtime server: `base64url(payload).base64url(hmac)`, signed with
 * SOCKET_INTERNAL_KEY (shared with socket-server.ts, which verifies it the same way).
 */
export function createSocketToken(claims: {
  userId: string
  sessionId: string
  name: string
}): string | null {
  const key = process.env.SOCKET_INTERNAL_KEY
  if (!key) return null
  const payload = Buffer.from(
    JSON.stringify({ ...claims, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS }),
  ).toString('base64url')
  const signature = createHmac('sha256', key).update(payload).digest('base64url')
  return `${payload}.${signature}`
}
