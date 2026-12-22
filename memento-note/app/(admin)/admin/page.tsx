import { getUsers } from '@/app/actions/admin'
import prisma from '@/lib/prisma'
import { AdminDashboardClient } from './dashboard-client'

async function getAdminDashboardStats() {
  const now = new Date()
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  const [userCount, noteCount, notebookCount, agentsEnabled, agentRunsToday, recentUsers] =
    await Promise.all([
      prisma.user.count().catch(() => 0),
      prisma.note.count({ where: { trashedAt: null } }).catch(() => 0),
      prisma.notebook.count().catch(() => 0),
      prisma.agent.count({ where: { isEnabled: true } }).catch(() => 0),
      prisma.agentAction.count({ where: { createdAt: { gte: dayAgo } } }).catch(() => 0),
      prisma.user
        .findMany({
          orderBy: { createdAt: 'desc' },
          take: 8,
          select: { id: true, name: true, email: true, createdAt: true, role: true },
        })
        .catch(() => []),
    ])

  const aiRequestsMonth = await prisma.aiUsageEvent
    .count({ where: { createdAt: { gte: monthStart } } })
    .catch(() => 0)

  return {
    userCount,
    noteCount,
    notebookCount,
    agentsEnabled,
    agentRunsToday,
    aiRequestsMonth,
    recentUsers,
  }
}

export default async function AdminPage() {
  const [users, stats] = await Promise.all([getUsers(), getAdminDashboardStats()])

  return (
    <AdminDashboardClient
      stats={{
        userCount: stats.userCount,
        noteCount: stats.noteCount,
        notebookCount: stats.notebookCount,
        agentsEnabled: stats.agentsEnabled,
        agentRunsToday: stats.agentRunsToday,
        aiRequestsMonth: stats.aiRequestsMonth,
        listedAccounts: users.length,
      }}
      recentUsers={stats.recentUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : null,
      }))}
    />
  )
}
