import { timingSafeEqual } from 'crypto'

/**
 * Cron endpoints: `Authorization: Bearer <CRON_SECRET>` only (never in the URL, which ends up in
 * access logs), compared in constant time. Missing secret = refused.
 */
export function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const provided = Buffer.from(request.headers.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  return provided.length === expected.length && timingSafeEqual(provided, expected)
}
