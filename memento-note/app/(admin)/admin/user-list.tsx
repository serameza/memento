'use client'

import { useState } from 'react'
import { deleteUser, updateUserRole } from '@/app/actions/admin'
import { toast } from 'sonner'
import { KeyRound, Trash2, Shield, ShieldOff } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { SettingsPill } from '@/components/settings/settings-rows'
import {
  AdminHeader,
  AdminPage,
  AdminTable,
  adminIconButton,
  adminMono,
  adminRowActions,
  adminTd,
  adminTh,
  adminTr,
  countLabel,
} from '@/components/admin-ui'
import { CreateUserDialog } from './create-user-dialog'
import { NewPasswordDialog } from './new-password-dialog'

export function UserList({ users, currentUserId }: { users: any[]; currentUserId?: string }) {
  const { t, language } = useLanguage()
  const [passwordUser, setPasswordUser] = useState<{ id: string; email: string } | null>(null)

  const handleDelete = async (id: string) => {
    if (!confirm(t('admin.users.confirmDelete'))) return
    try {
      await deleteUser(id)
      toast.success(t('admin.users.deleteSuccess'))
    } catch (e) {
      toast.error(t('admin.users.deleteFailed'))
    }
  }

  const handleRoleToggle = async (user: any) => {
    const newRole = user.role === 'ADMIN' ? 'USER' : 'ADMIN'
    try {
      await updateUserRole(user.id, newRole)
      toast.success(t('admin.users.roleUpdateSuccess', { role: newRole }))
    } catch (e) {
      toast.error(t('admin.users.roleUpdateFailed'))
    }
  }

  const nf = new Intl.NumberFormat(language)
  const fmt = (n: number) => nf.format(n)
  const admins = users.filter((u) => u.role === 'ADMIN').length
  const intro = t('appViews.admin.users.intro', {
    accounts: countLabel(t, 'appViews.admin.dashboard.accounts', users.length, fmt),
    admins: countLabel(t, 'appViews.admin.users.admins', admins, fmt),
  })

  return (
    <AdminPage>
      <AdminHeader title={t('admin.users.title')} intro={intro} actions={<CreateUserDialog />} />

      <AdminTable tableClassName="min-w-[48rem]">
        <caption className="sr-only">{t('admin.users.title')}</caption>
        <thead>
          <tr>
            <th scope="col" className={adminTh}>
              {t('admin.users.table.name')}
            </th>
            <th scope="col" className={adminTh}>
              {t('admin.users.table.role')}
            </th>
            <th scope="col" className={adminTh}>
              {t('admin.users.table.createdAt')}
            </th>
            <th scope="col" className={adminTh}>
              {t('admin.users.table.lastSeen')}
            </th>
            <th scope="col" className={cn(adminTh, 'text-end')}>
              {t('admin.users.table.logins')}
            </th>
            <th scope="col" className={cn(adminTh, 'text-end')}>
              <span className="sr-only">{t('admin.users.table.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => {
            const isAdmin = user.role === 'ADMIN'
            return (
              <tr key={user.id} className={adminTr}>
                <td className={cn(adminTd, 'max-w-[22rem]')}>
                  <p className="truncate font-medium text-foreground">
                    {user.name || t('common.notAvailable')}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </td>
                <td className={adminTd}>
                  {isAdmin ? (
                    <SettingsPill>{t('admin.users.roles.admin')}</SettingsPill>
                  ) : (
                    <span className="text-muted-foreground">{t('admin.users.roles.user')}</span>
                  )}
                </td>
                <td className={cn(adminTd, adminMono, 'whitespace-nowrap')}>
                  {new Date(user.createdAt).toLocaleDateString(language)}
                </td>
                <td className={cn(adminTd, adminMono, 'whitespace-nowrap')}>
                  {user.lastSeenAt ? (
                    new Date(user.lastSeenAt).toLocaleString(language, {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })
                  ) : (
                    <span className="text-muted-foreground">{t('admin.users.neverSeen')}</span>
                  )}
                </td>
                <td className={cn(adminTd, adminMono, 'text-end')}>{user.loginCount}</td>
                <td className={cn(adminTd, 'py-2')}>
                  {/* Nobody demotes or deletes the account they are using. */}
                  <div className={cn(adminRowActions, user.id === currentUserId && 'invisible')}>
                    <button
                      type="button"
                      onClick={() => setPasswordUser(user)}
                      title={t('admin.users.newPassword')}
                      aria-label={t('admin.users.newPassword')}
                      className={adminIconButton}
                    >
                      <KeyRound size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRoleToggle(user)}
                      title={isAdmin ? t('admin.users.demote') : t('admin.users.promote')}
                      aria-label={isAdmin ? t('admin.users.demote') : t('admin.users.promote')}
                      className={adminIconButton}
                    >
                      {isAdmin ? <ShieldOff size={15} /> : <Shield size={15} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(user.id)}
                      title={t('common.delete')}
                      aria-label={t('common.delete')}
                      className={cn(
                        adminIconButton,
                        'hover:bg-destructive/10 hover:text-destructive',
                      )}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </AdminTable>

      {passwordUser && (
        <NewPasswordDialog user={passwordUser} onClose={() => setPasswordUser(null)} />
      )}
    </AdminPage>
  )
}
