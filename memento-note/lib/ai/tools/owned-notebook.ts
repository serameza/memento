import { prisma } from '@/lib/prisma'

/**
 * The notebook id if it belongs to this user, otherwise null (the note goes to the inbox).
 * Tool arguments come from a model, which untrusted content can steer.
 */
export async function ownedNotebookId(
  notebookId: string | null | undefined,
  userId: string,
): Promise<string | null> {
  if (!notebookId) return null
  const notebook = await prisma.notebook.findFirst({
    where: { id: notebookId, userId },
    select: { id: true },
  })
  return notebook?.id ?? null
}
