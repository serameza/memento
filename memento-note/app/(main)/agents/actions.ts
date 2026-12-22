'use server'

import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { listPendingProposals } from '@/lib/agents/proposals'

/**
 * Everything the Agents view shows, read in one go (no AI call): agents with their last runs,
 * proposals awaiting approval, the journal of recent runs and pending agent suggestions.
 * The page renders it on the server and refreshes it with this same action.
 */

const RECENT_RUNS = 10
const JOURNAL_SIZE = 8
const PROPOSAL_WINDOW_MS = 30 * 60 * 1000

export interface OverviewNotebook {
  id: string
  name: string
  icon?: string | null
  color?: string | null
}

export interface OverviewAgent {
  id: string
  name: string
  description: string | null
  type: string | null
  role: string
  sourceUrls: string | null
  sourceNotebookId: string | null
  sourceNoteIds: string | null
  targetNotebookId: string | null
  frequency: string
  isEnabled: boolean
  lastRun: Date | null
  nextRun: Date | null
  createdAt: Date
  updatedAt: Date
  tools: string | null
  maxSteps: number
  notifyEmail: boolean
  includeImages: boolean
  scheduledTime: string | null
  scheduledDay: number | null
  timezone: string | null
  slideTheme: string | null
  slideStyle: string | null
  _count: { actions: number }
  /** Most recent first, at most RECENT_RUNS. */
  actions: { id: string; status: string; createdAt: Date }[]
  notebook: OverviewNotebook | null
  /** Proposals of this agent still awaiting a decision. */
  pendingProposals: number
}

export interface OverviewProposal {
  id: string
  noteId: string
  noteTitle: string | null
  noteExcerpt: string
  notebook: { id: string | null; name: string; isNew: boolean; color: string | null } | null
  labels: string[]
  title: string | null
  reason: string | null
  createdAt: Date
  agent: {
    id: string
    name: string
    notebookId: string | null
    notebookColor: string | null
  } | null
}

export interface JournalEntry {
  id: string
  status: string
  createdAt: Date
  agent: {
    id: string
    name: string
    type: string | null
    notebookId: string | null
    notebookColor: string | null
  }
  /** Note produced by the run, when it still exists. */
  note: { id: string; title: string | null; notebook: OverviewNotebook | null } | null
  /** Proposals created by this run (sorting agent). */
  proposals: number
}

export interface SuggestionItem {
  id: string
  topic: string
  reason: string
  suggestedType: string
  suggestedFrequency: string
  relatedNoteCount: number
}

export interface AgentsOverview {
  agents: OverviewAgent[]
  proposals: OverviewProposal[]
  journal: JournalEntry[]
  suggestions: SuggestionItem[]
}

function countJson(raw: string): number {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.length : 0
  } catch {
    return 0
  }
}

export async function getAgentsOverview(): Promise<AgentsOverview> {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')
  const userId = session.user.id

  const [agents, proposals, recent, suggestions] = await Promise.all([
    prisma.agent.findMany({
      where: { userId, NOT: { frequency: 'one-shot' } },
      include: {
        _count: { select: { actions: true } },
        actions: {
          orderBy: { createdAt: 'desc' },
          take: RECENT_RUNS,
          select: { id: true, status: true, createdAt: true },
        },
        notebook: { select: { id: true, name: true, icon: true, color: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    listPendingProposals(userId),
    prisma.agentAction.findMany({
      where: { agent: { userId, NOT: { frequency: 'one-shot' } } },
      orderBy: { createdAt: 'desc' },
      take: JOURNAL_SIZE,
      select: {
        id: true,
        status: true,
        createdAt: true,
        result: true,
        agent: {
          select: {
            id: true,
            name: true,
            type: true,
            notebook: { select: { id: true, color: true } },
          },
        },
      },
    }),
    prisma.agentSuggestion.findMany({
      where: { userId, status: 'pending' },
      orderBy: { updatedAt: 'desc' },
      take: 3,
    }),
  ])

  // Which agent made each pending proposal (listPendingProposals does not say).
  const proposalAgents = proposals.length
    ? await prisma.agentProposal.findMany({
        where: { id: { in: proposals.map((p) => p.id) }, userId },
        select: {
          id: true,
          agent: {
            select: { id: true, name: true, notebook: { select: { id: true, color: true } } },
          },
        },
      })
    : []
  const agentOfProposal = new Map(proposalAgents.map((p) => [p.id, p.agent]))
  const pendingByAgent = new Map<string, number>()
  for (const p of proposalAgents) {
    if (p.agent) pendingByAgent.set(p.agent.id, (pendingByAgent.get(p.agent.id) ?? 0) + 1)
  }

  const notebookIds = proposals.map((p) => p.notebook?.id).filter((id): id is string => !!id)
  const noteIds = recent.map((r) => r.result).filter((id): id is string => !!id)
  const [proposalNotebooks, producedNotes, runProposals] = await Promise.all([
    notebookIds.length
      ? prisma.notebook.findMany({
          where: { id: { in: notebookIds }, userId },
          select: { id: true, color: true },
        })
      : Promise.resolve([]),
    noteIds.length
      ? prisma.note.findMany({
          where: { id: { in: noteIds }, userId, trashedAt: null },
          select: {
            id: true,
            title: true,
            notebook: { select: { id: true, name: true, icon: true, color: true } },
          },
        })
      : Promise.resolve([]),
    recent.some((r) => r.agent.type === 'inbox-triage')
      ? prisma.agentProposal.findMany({
          where: {
            userId,
            agentId: {
              in: recent.filter((r) => r.agent.type === 'inbox-triage').map((r) => r.agent.id),
            },
            createdAt: { gte: recent[recent.length - 1].createdAt },
            NOT: { status: 'skipped' },
          },
          select: { agentId: true, createdAt: true },
        })
      : Promise.resolve([]),
  ])
  const notebookColor = new Map(proposalNotebooks.map((nb) => [nb.id, nb.color]))
  const noteById = new Map(producedNotes.map((n) => [n.id, n]))

  return {
    agents: agents.map((agent) => ({
      ...agent,
      pendingProposals: pendingByAgent.get(agent.id) ?? 0,
    })),
    proposals: proposals.map((p) => {
      const agent = agentOfProposal.get(p.id)
      return {
        ...p,
        notebook: p.notebook
          ? {
              ...p.notebook,
              color: p.notebook.id ? (notebookColor.get(p.notebook.id) ?? null) : null,
            }
          : null,
        agent: agent
          ? {
              id: agent.id,
              name: agent.name,
              notebookId: agent.notebook?.id ?? null,
              notebookColor: agent.notebook?.color ?? null,
            }
          : null,
      }
    }),
    journal: recent.map((run) => {
      const start = run.createdAt.getTime()
      const proposalsOfRun =
        run.agent.type === 'inbox-triage'
          ? runProposals.filter(
              (p) =>
                p.agentId === run.agent.id &&
                p.createdAt.getTime() >= start &&
                p.createdAt.getTime() <= start + PROPOSAL_WINDOW_MS,
            ).length
          : 0
      const note = run.result ? noteById.get(run.result) : undefined
      return {
        id: run.id,
        status: run.status,
        createdAt: run.createdAt,
        agent: {
          id: run.agent.id,
          name: run.agent.name,
          type: run.agent.type,
          notebookId: run.agent.notebook?.id ?? null,
          notebookColor: run.agent.notebook?.color ?? null,
        },
        note: note ? { id: note.id, title: note.title, notebook: note.notebook } : null,
        proposals: proposalsOfRun,
      }
    }),
    suggestions: suggestions.map((s) => ({
      id: s.id,
      topic: s.topic,
      reason: s.reason,
      suggestedType: s.suggestedType,
      suggestedFrequency: s.suggestedFrequency,
      relatedNoteCount: countJson(s.relatedNoteIds),
    })),
  }
}
