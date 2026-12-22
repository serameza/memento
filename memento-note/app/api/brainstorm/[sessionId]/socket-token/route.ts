import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { createSocketToken } from '@/lib/socket-token'

/** Token proving to the realtime server that the caller belongs to this brainstorm session. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { sessionId } = await params
  const userId = session.user.id

  const member = await prisma.brainstormSession.findFirst({
    where: {
      id: sessionId,
      OR: [{ userId }, { participants: { some: { userId } } }],
    },
    select: { id: true },
  })
  if (!member) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const token = createSocketToken({ userId, sessionId, name: session.user.name || 'Guest' })
  if (!token) {
    return NextResponse.json({ error: 'Realtime not configured' }, { status: 503 })
  }
  return NextResponse.json({ token })
}
