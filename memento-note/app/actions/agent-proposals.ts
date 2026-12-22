'use server'

import { revalidatePath } from 'next/cache'
import { auth } from '@/auth'
import {
  decideProposal,
  listPendingProposals,
  countPendingProposals,
  type PendingProposal,
  type ProposalOutcome,
} from '@/lib/agents/proposals'

async function requireUserId(): Promise<string> {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')
  return session.user.id
}

export async function getInboxProposals(): Promise<PendingProposal[]> {
  return listPendingProposals(await requireUserId())
}

export async function getInboxProposalCount(): Promise<number> {
  const session = await auth()
  return session?.user?.id ? countPendingProposals(session.user.id) : 0
}

export async function decideInboxProposal(
  proposalId: string,
  accept: boolean,
): Promise<ProposalOutcome> {
  if (typeof proposalId !== 'string' || !proposalId) return 'not_found'
  const outcome = await decideProposal(await requireUserId(), proposalId, accept === true)
  if (outcome === 'accepted') revalidatePath('/home')
  return outcome
}

export async function acceptAllInboxProposals(): Promise<{ accepted: number; expired: number }> {
  const userId = await requireUserId()
  let accepted = 0
  let expired = 0
  for (const proposal of await listPendingProposals(userId)) {
    const outcome = await decideProposal(userId, proposal.id, true)
    if (outcome === 'accepted') accepted++
    else if (outcome === 'expired') expired++
  }
  if (accepted) revalidatePath('/home')
  return { accepted, expired }
}
