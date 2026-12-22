/**
 * Agent proposals awaiting approval. Server-internal: callers pass the
 * authenticated user's id. A proposal whose note left the inbox in the meantime expires
 * instead of being applied over the user's own choice.
 */
import prisma from '@/lib/prisma'
import { applyNoteOrganization } from '@/lib/notes/apply-note-organization'
import { INBOX_TRIAGE_KIND, type InboxTriagePayload } from '@/lib/agents/playbooks/inbox-triage'

export interface PendingProposal {
  id: string
  noteId: string
  noteTitle: string | null
  noteExcerpt: string
  notebook: { id: string | null; name: string; isNew: boolean } | null
  labels: string[]
  title: string | null
  reason: string | null
  createdAt: Date
}

function parsePayload(raw: string): InboxTriagePayload {
  try {
    const value = JSON.parse(raw) as InboxTriagePayload
    return value && typeof value === 'object' ? value : {}
  } catch {
    return {}
  }
}

/** Expires proposals whose note is no longer in the inbox (moved, trashed or archived). */
async function expireStale(userId: string): Promise<void> {
  await prisma.agentProposal.updateMany({
    where: {
      userId,
      kind: INBOX_TRIAGE_KIND,
      status: 'pending',
      note: {
        OR: [{ notebookId: { not: null } }, { trashedAt: { not: null } }, { isArchived: true }],
      },
    },
    data: { status: 'expired', decidedAt: new Date() },
  })
}

export async function listPendingProposals(userId: string): Promise<PendingProposal[]> {
  await expireStale(userId)
  const rows = await prisma.agentProposal.findMany({
    where: { userId, kind: INBOX_TRIAGE_KIND, status: 'pending' },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      noteId: true,
      payload: true,
      reason: true,
      createdAt: true,
      note: { select: { title: true, content: true } },
    },
  })
  const notebookIds = rows
    .map((r) => parsePayload(r.payload).notebookId)
    .filter((id): id is string => !!id)
  const notebooks = new Map(
    (
      await prisma.notebook.findMany({
        where: { id: { in: notebookIds }, userId, trashedAt: null },
        select: { id: true, name: true },
      })
    ).map((nb) => [nb.id, nb.name]),
  )

  return rows.map((row) => {
    const payload = parsePayload(row.payload)
    const existingName = payload.notebookId ? notebooks.get(payload.notebookId) : undefined
    return {
      id: row.id,
      noteId: row.noteId,
      noteTitle: row.note.title,
      noteExcerpt: row.note.content
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 160),
      notebook: existingName
        ? { id: payload.notebookId!, name: existingName, isNew: false }
        : payload.newNotebookName
          ? { id: null, name: payload.newNotebookName, isNew: true }
          : null,
      labels: payload.labels ?? [],
      title: payload.title ?? null,
      reason: row.reason,
      createdAt: row.createdAt,
    }
  })
}

export async function countPendingProposals(userId: string): Promise<number> {
  await expireStale(userId)
  return prisma.agentProposal.count({
    where: { userId, kind: INBOX_TRIAGE_KIND, status: 'pending' },
  })
}

async function resolveNotebook(
  userId: string,
  payload: InboxTriagePayload,
): Promise<string | null | undefined> {
  if (payload.notebookId) {
    const owned = await prisma.notebook.findFirst({
      where: { id: payload.notebookId, userId, trashedAt: null },
      select: { id: true },
    })
    if (owned) return owned.id
  }
  const name = payload.newNotebookName?.trim()
  if (!name) return undefined
  const existing = await prisma.notebook.findFirst({
    where: { userId, trashedAt: null, name: { equals: name, mode: 'insensitive' } },
    select: { id: true },
  })
  if (existing) return existing.id
  const created = await prisma.notebook.create({
    data: { userId, name, order: await prisma.notebook.count({ where: { userId } }) },
    select: { id: true },
  })
  return created.id
}

export type ProposalOutcome = 'accepted' | 'rejected' | 'expired' | 'not_found'

export async function decideProposal(
  userId: string,
  proposalId: string,
  accept: boolean,
): Promise<ProposalOutcome> {
  const proposal = await prisma.agentProposal.findFirst({
    where: { id: proposalId, userId, status: 'pending' },
    select: {
      id: true,
      noteId: true,
      payload: true,
      note: { select: { notebookId: true, trashedAt: true, isArchived: true } },
    },
  })
  if (!proposal) return 'not_found'

  // Claim the proposal first so a double click cannot apply it twice.
  const claimed = await prisma.agentProposal.updateMany({
    where: { id: proposal.id, status: 'pending' },
    data: { status: accept ? 'accepted' : 'rejected', decidedAt: new Date() },
  })
  if (claimed.count === 0) return 'not_found'
  if (!accept) return 'rejected'

  const stillInInbox =
    !proposal.note.notebookId && !proposal.note.trashedAt && !proposal.note.isArchived
  const payload = parsePayload(proposal.payload)
  const notebookId = stillInInbox ? await resolveNotebook(userId, payload) : undefined
  const applied =
    stillInInbox &&
    (await applyNoteOrganization({
      userId,
      noteId: proposal.noteId,
      notebookId,
      addLabels: payload.labels,
      title: payload.title,
      reason: 'agent-proposal',
    }))
  if (!applied) {
    await prisma.agentProposal.update({ where: { id: proposal.id }, data: { status: 'expired' } })
    return 'expired'
  }
  return 'accepted'
}
