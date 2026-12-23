import 'server-only'
import prisma from '@/lib/prisma'
import { isDemoMode } from './mode'

/** First page of the demo: the first notebook shown as a gallery, so that visitors see pictures. */
export async function demoFirstPage(userId: string): Promise<string | undefined> {
  if (!isDemoMode()) return undefined
  const notebook = await prisma.notebook.findFirst({
    where: { userId, viewMode: 'grid', trashedAt: null },
    orderBy: { order: 'asc' },
    select: { id: true },
  })
  return notebook ? `/home?notebook=${notebook.id}` : undefined
}
