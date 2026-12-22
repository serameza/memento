import { auth } from '@/auth'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

type AuthResult = { ok: true; userId: string } | { ok: false; response: NextResponse }

/**
 * Admin guard for API routes — checks user role in DB, returns 401/403 on failure.
 *
 * Usage:
 * ```ts
 * const auth = await requireAdminOrResponse()
 * if (!auth.ok) return auth.response
 * const userId = auth.userId
 * ```
 */
export async function requireAdminOrResponse(): Promise<AuthResult> {
  const session = await auth()
  if (!session?.user?.id) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  })
  if (user?.role !== 'ADMIN') {
    return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { ok: true, userId: session.user.id }
}
