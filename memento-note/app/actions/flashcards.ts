'use server'

import { auth } from '@/auth'
import prisma from '@/lib/prisma'

/** Number of review cards due now (navigation badge on “Review”). */
export async function getDueFlashcardCount(): Promise<number> {
  const session = await auth()
  if (!session?.user?.id) return 0
  return prisma.flashcard.count({
    where: { deck: { userId: session.user.id }, nextReviewAt: { lte: new Date() } },
  })
}
