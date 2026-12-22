'use server'

import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { ownedNotebookId } from '@/lib/ai/tools/owned-notebook'

/**
 * Create a new empty conversation and return its id.
 * Called before streaming so the client knows the conversationId upfront.
 */
export async function createConversation(title: string, notebookId?: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const conversation = await prisma.conversation.create({
    data: {
      userId: session.user.id,
      notebookId: await ownedNotebookId(notebookId, session.user.id),
      title: title.substring(0, 80) + (title.length > 80 ? '...' : ''),
    },
  })

  return { id: conversation.id, title: conversation.title }
}
