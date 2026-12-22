import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import { z } from 'zod'
import { createHash, timingSafeEqual } from 'crypto'
import { logActivity } from '@/lib/brainstorm-collab'

const joinSchema = z.object({
  token: z.string().min(1),
})

const INVITED_SESSION = {
  id: true,
  inviteToken: true,
  inviteExpiry: true,
  userId: true,
  seedIdea: true,
} as const

/** Session and role an invite link gives: the stored token for an editor, a derived one for a viewer. */
async function findInvite(token: string) {
  const [viewerSessionId, signature] = token.split('.')
  if (!signature) {
    const session = await prisma.brainstormSession.findFirst({
      where: { inviteToken: token },
      select: INVITED_SESSION,
    })
    return session && { session, role: 'editor' as const }
  }
  const session = await prisma.brainstormSession.findUnique({
    where: { id: viewerSessionId },
    select: INVITED_SESSION,
  })
  if (!session?.inviteToken) return null
  const expected = Buffer.from(
    createHash('sha256').update(`${session.inviteToken}:viewer`).digest('hex'),
  )
  const received = Buffer.from(signature)
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null
  return { session, role: 'viewer' as const }
}

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { token } = joinSchema.parse(body)

    const invite = await findInvite(token)

    if (!invite) {
      return NextResponse.json({ error: 'Invalid invite token' }, { status: 404 })
    }
    const brainstormSession = invite.session

    if (brainstormSession.inviteExpiry && brainstormSession.inviteExpiry < new Date()) {
      return NextResponse.json({ error: 'Invite expired' }, { status: 410 })
    }

    const existing = await prisma.brainstormParticipant.findFirst({
      where: { sessionId: brainstormSession.id, userId: session.user.id },
    })

    if (existing) {
      return NextResponse.json({
        success: true,
        sessionId: brainstormSession.id,
        role: existing.role,
      })
    }

    const participant = await prisma.brainstormParticipant.create({
      data: {
        sessionId: brainstormSession.id,
        userId: session.user.id,
        role: invite.role,
      },
    })

    await logActivity(brainstormSession.id, 'joined', session.user.id)

    try {
      const joinerName = session.user.name || 'Someone'
      const seedPreview =
        brainstormSession.seedIdea.length > 40
          ? brainstormSession.seedIdea.substring(0, 40) + '…'
          : brainstormSession.seedIdea
      await prisma.notification.create({
        data: {
          userId: brainstormSession.userId,
          type: 'brainstorm_joined',
          title: `${joinerName} joined your brainstorm`,
          message: seedPreview,
          actionUrl: `/brainstorm?session=${brainstormSession.id}`,
          relatedId: brainstormSession.id,
        },
      })
    } catch {
      // the notification is optional
    }

    return NextResponse.json(
      {
        success: true,
        sessionId: brainstormSession.id,
        role: participant.role,
      },
      { status: 201 },
    )
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }
    console.error('Error joining brainstorm:', error)
    return NextResponse.json({ error: 'Failed to join' }, { status: 500 })
  }
}
