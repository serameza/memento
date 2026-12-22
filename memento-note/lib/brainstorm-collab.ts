import prisma from '@/lib/prisma'

type UsageOwnerContext = {
  usageOwnerId: string
  isGuestActor: boolean
}

/** Account whose AI settings a session uses, from an already-loaded session row (no extra query). */
export function usageOwnerFromSession(
  sessionUserId: string,
  requestingUserId: string,
): UsageOwnerContext {
  if (!sessionUserId) {
    throw new Error('Session has no owner — cannot resolve its AI settings')
  }
  return {
    usageOwnerId: sessionUserId,
    isGuestActor: sessionUserId !== requestingUserId,
  }
}

export async function verifyParticipant(
  sessionId: string,
  userId: string,
  requiredRole?: 'host' | 'editor' | 'viewer',
): Promise<{ isParticipant: boolean; role: string }> {
  const participant = await prisma.brainstormParticipant.findFirst({
    where: { sessionId, userId },
  })

  if (!participant) {
    return { isParticipant: false, role: 'none' }
  }

  await prisma.brainstormParticipant.update({
    where: { id: participant.id },
    data: { lastSeenAt: new Date() },
  })

  if (requiredRole === 'host' && participant.role !== 'host') {
    return { isParticipant: false, role: participant.role }
  }
  if (requiredRole === 'editor' && participant.role === 'viewer') {
    return { isParticipant: false, role: participant.role }
  }

  return { isParticipant: true, role: participant.role }
}

export async function logActivity(
  sessionId: string,
  action: string,
  userId?: string | null,
  details?: Record<string, unknown>,
) {
  await prisma.brainstormActivity.create({
    data: {
      sessionId,
      userId: userId || null,
      action,
      details: details ? JSON.stringify(details) : null,
    },
  })
}

// Which account and which notes AI calls may use.
// - Host: all of their notes (publicNoteIds = null)
// - Guest: only the session's public context notes (publicNoteIds is a list, possibly empty)
export async function resolveAiContextUserId(
  sessionId: string,
  requestingUserId: string,
): Promise<{ aiUserId: string; isGuest: boolean; publicNoteIds: string[] | null }> {
  const session = await prisma.brainstormSession.findUnique({
    where: { id: sessionId },
    select: {
      userId: true,
      contextNoteIds: true,
    },
  })

  if (!session) throw new Error('Session not found')

  const isHost = session.userId === requestingUserId
  if (isHost) {
    return { aiUserId: requestingUserId, isGuest: false, publicNoteIds: null }
  }

  // Guest: only the notes the host declared public
  const publicNoteIds: string[] = session.contextNoteIds
    ? (JSON.parse(session.contextNoteIds) as string[])
    : []

  return {
    aiUserId: session.userId,
    isGuest: true,
    publicNoteIds: publicNoteIds.length > 0 ? publicNoteIds : [],
  }
}

// Notes injected into a guest's AI prompt are truncated and named people ("First Last") masked.
export function sanitizeNotesForGuest(
  notes: { id: string; title: string | null; summary: string }[],
): { id: string; title: string; summary: string }[] {
  const namedEntityRe = /\b[A-ZÀ-Ü][a-zà-ü]+ [A-ZÀ-Ü][a-zà-ü]+\b/g
  return notes.map((n) => ({
    id: n.id,
    title: (n.title || 'Note').replace(namedEntityRe, '[Person]'),
    summary: n.summary.slice(0, 80).replace(namedEntityRe, '[Person]') + '…',
  }))
}

export async function captureSnapshot(
  sessionId: string,
  label: string,
  activityId?: string,
): Promise<void> {
  const ideas = await prisma.brainstormIdea.findMany({
    where: { sessionId, status: 'active' },
    select: {
      id: true,
      title: true,
      waveNumber: true,
      positionX: true,
      positionY: true,
      parentIdeaId: true,
      noveltyScore: true,
      createdByType: true,
      status: true,
    },
    orderBy: [{ waveNumber: 'asc' }, { createdAt: 'asc' }],
  })

  const maxStep = await prisma.brainstormSnapshot.findFirst({
    where: { sessionId },
    orderBy: { step: 'desc' },
    select: { step: true },
  })

  await prisma.brainstormSnapshot.create({
    data: {
      sessionId,
      activityId: activityId || null,
      step: (maxStep?.step || 0) + 1,
      label,
      ideaGraph: JSON.stringify(ideas),
    },
  })
}
