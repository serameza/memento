import prisma from '@/lib/prisma'

/** A visit is recorded at most once an hour, to avoid a database write on every page. */
export const LAST_SEEN_INTERVAL_MS = 60 * 60 * 1000

export function isSeenStale(lastSeenAt: Date | null | undefined, now = Date.now()): boolean {
  return !lastSeenAt || now - lastSeenAt.getTime() >= LAST_SEEN_INTERVAL_MS
}

/** Records the user's last visit. Never throws. */
export async function markUserSeen(userId: string): Promise<void> {
  try {
    await prisma.user.update({ where: { id: userId }, data: { lastSeenAt: new Date() } })
  } catch (err) {
    console.error('[last-seen] write failed:', err)
  }
}
