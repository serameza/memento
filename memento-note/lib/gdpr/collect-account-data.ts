import prisma from '@/lib/prisma'

/** Fields never exported: credentials, tokens and ciphertexts. */
const SECRET_FIELDS = new Set([
  'password',
  'resetToken',
  'resetTokenExpiry',
  'sessionVersion',
  'access_token',
  'refresh_token',
  'id_token',
  'session_state',
  'encryptedKey',
  'keyHash',
  'integrationTokens',
])

function stripSecrets<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripSecrets) as T
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([key]) => !SECRET_FIELDS.has(key))
        .map(([key, v]) => [key, stripSecrets(v)]),
    ) as T
  }
  return value
}

/**
 * Everything stored about a user beyond notes, notebooks, labels and brainstorms (exported
 * separately), for GDPR access and portability (art. 15 and 20). Secrets are removed.
 */
export async function collectAccountData(userId: string) {
  const where = { userId }
  const data = {
    profile: await prisma.user.findUnique({ where: { id: userId } }),
    linkedAccounts: await prisma.account.findMany({ where }),
    aiSettings: await prisma.userAISettings.findUnique({ where }),
    aiConsentLog: await prisma.aiConsentLog.findMany({ where }),
    apiKeys: await prisma.userAPIKey.findMany({ where }),
    noteHistory: await prisma.noteHistory.findMany({ where }),
    noteShares: await prisma.noteShare.findMany({ where }),
    aiFeedback: await prisma.aiFeedback.findMany({ where }),
    memoryEchoInsights: await prisma.memoryEchoInsight.findMany({ where }),
    noteClusters: await prisma.noteCluster.findMany({ where }),
    clusterMembers: await prisma.clusterMember.findMany({ where }),
    bridgeNotes: await prisma.bridgeNote.findMany({ where }),
    bridgeSuggestions: await prisma.bridgeSuggestion.findMany({ where }),
    agents: await prisma.agent.findMany({ where, include: { actions: true, watchItems: true } }),
    agentSuggestions: await prisma.agentSuggestion.findMany({ where }),
    agentProposals: await prisma.agentProposal.findMany({ where }),
    conversations: await prisma.conversation.findMany({ where, include: { messages: true } }),
    canvases: await prisma.canvas.findMany({ where }),
    flashcardDecks: await prisma.flashcardDeck.findMany({ where, include: { flashcards: true } }),
    notifications: await prisma.notification.findMany({ where }),
    brainstormParticipations: await prisma.brainstormParticipant.findMany({ where }),
    brainstormActivities: await prisma.brainstormActivity.findMany({ where }),
    brainstormShares: await prisma.brainstormShare.findMany({ where }),
    gmailScanHistory: await prisma.gmailScanHistory.findMany({ where }),
    auditLog: await prisma.auditLog.findMany({ where }),
  }
  return stripSecrets(data)
}
