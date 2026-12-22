'use client'

import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import {
  AdminFigures,
  AdminHeader,
  AdminPage,
  adminMono,
  adminPillLink,
  countLabel,
} from '@/components/admin-ui'
import { SettingsGroup, SettingsPill } from '@/components/settings/settings-rows'

type DashboardStats = {
  userCount: number
  noteCount: number
  notebookCount: number
  agentsEnabled: number
  agentRunsToday: number
  aiRequestsMonth: number
  listedAccounts: number
}

type RecentUser = {
  id: string
  name: string | null
  email: string | null
  role: string
  createdAt: string | null
}

export function AdminDashboardClient({
  stats,
  recentUsers,
}: {
  stats: DashboardStats
  recentUsers: RecentUser[]
}) {
  const { t, language } = useLanguage()
  const nf = new Intl.NumberFormat(language)
  const fmt = (n: number) => nf.format(n)
  const base = 'appViews.admin.dashboard'

  const intro = countLabel(t, `${base}.runs`, stats.agentRunsToday, fmt)

  const shortcuts = [
    { href: '/admin/ai', label: t('admin.sidebar.aiManagement') },
    { href: '/admin/users', label: t('admin.sidebar.users') },
    { href: '/admin/settings', label: t('admin.sidebar.settings') },
  ]

  return (
    <AdminPage>
      <AdminHeader
        title={t('admin.sidebar.dashboard')}
        intro={intro}
        actions={shortcuts.map((s) => (
          <Link key={s.href} href={s.href} className={adminPillLink}>
            {s.label}
          </Link>
        ))}
      />

      <AdminFigures
        items={[
          { key: 'users', value: fmt(stats.userCount), label: t(`${base}.figUsers`) },
          {
            key: 'notes',
            value: fmt(stats.noteCount),
            label: t(`${base}.figNotes`),
            hint: t(`${base}.figNotesHint`, { count: fmt(stats.notebookCount) }),
          },
          { key: 'agents', value: fmt(stats.agentsEnabled), label: t(`${base}.figAgents`) },
          { key: 'runs', value: fmt(stats.agentRunsToday), label: t(`${base}.figRuns`) },
          { key: 'ai', value: fmt(stats.aiRequestsMonth), label: t(`${base}.figAi`) },
        ]}
      />

      <div className="mt-12">
        <SettingsGroup
          title={t(`${base}.recentTitle`)}
          description={t(`${base}.recentDesc`, { count: fmt(stats.listedAccounts) })}
          actions={
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1 rounded-md text-[13px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t(`${base}.seeAll`)}
              <ArrowUpRight size={13} aria-hidden className="rtl:-scale-x-100" />
            </Link>
          }
        >
          {recentUsers.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted-foreground">
              {t(`${base}.recentEmpty`)}
            </p>
          ) : (
            recentUsers.map((u) => (
              <div key={u.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {u.name || u.email}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {u.role === 'ADMIN' ? (
                    <SettingsPill>{t('admin.users.roles.admin')}</SettingsPill>
                  ) : null}
                  <span className={adminMono}>
                    {u.createdAt ? new Date(u.createdAt).toLocaleDateString(language) : '—'}
                  </span>
                </div>
              </div>
            ))
          )}
        </SettingsGroup>
      </div>
    </AdminPage>
  )
}
