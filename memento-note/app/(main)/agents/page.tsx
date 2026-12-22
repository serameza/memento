import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getAgentsOverview } from './actions'
import { AgentsPageClient } from './agents-page-client'

export default async function AgentsPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const userId = session.user.id

  const [overview, notebooks] = await Promise.all([
    getAgentsOverview(),
    prisma.notebook.findMany({
      where: { userId, trashedAt: null },
      orderBy: { order: 'asc' },
      select: { id: true, name: true, icon: true, color: true, parentId: true, trashedAt: true },
    }),
  ])

  return <AgentsPageClient overview={overview} notebooks={notebooks} />
}
