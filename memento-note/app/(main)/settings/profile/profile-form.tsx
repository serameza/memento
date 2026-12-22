'use client'

import { updateProfile, changePassword } from '@/app/actions/profile'
import { MIN_PASSWORD_LENGTH } from '@/lib/auth/password'
import { performSignOut } from '@/lib/auth-client'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SettingsGroup, SettingsRow } from '@/components/settings/settings-rows'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'

export function ProfileForm({
  user,
}: {
  user: { name: string | null; email: string; image: string | null }
}) {
  const { t } = useLanguage()

  const initial = (user.name || user.email || 'U')[0].toUpperCase()

  return (
    <div className="space-y-12">
      {/* Identity: large avatar, name in serif */}
      <section className="flex items-center gap-5">
        <Avatar className="size-20 shrink-0 rounded-full ring-1 ring-border sm:size-24">
          {user.image ? <AvatarImage src={user.image} alt="" /> : null}
          <AvatarFallback className="rounded-full bg-surface-sunken font-serif text-[36px] font-normal text-foreground sm:text-[42px]">
            {initial}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate font-serif text-[28px] font-normal leading-[1.15] tracking-[-0.01em] text-foreground sm:text-[32px]">
            {user.name || user.email}
          </p>
          <p className="mt-1 truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
      </section>

      <SettingsGroup title={t('profile.accountSettings')} description={t('profile.description')}>
        <form
          action={async (formData) => {
            const result = await updateProfile({ name: formData.get('name') as string })
            if (result?.error) toast.error(t('profile.updateFailed'))
            else toast.success(t('profile.updateSuccess'))
          }}
        >
          <SettingsRow
            label={t('profile.displayName')}
            htmlFor="profile-name"
            stack
            control={
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <Input
                  id="profile-name"
                  name="name"
                  defaultValue={user.name || ''}
                  autoComplete="name"
                  className="h-9 w-full rounded-lg sm:w-60"
                />
                <Button type="submit" variant="outline" className="h-9 rounded-full px-4">
                  {t('general.save')}
                </Button>
              </div>
            }
          />
        </form>

        <SettingsRow
          label={t('profile.email')}
          htmlFor="profile-email"
          stack
          control={
            <Input
              id="profile-email"
              type="email"
              value={user.email}
              readOnly
              dir="ltr"
              className="h-9 w-full rounded-lg bg-muted text-muted-foreground sm:w-[19rem]"
            />
          }
        />
      </SettingsGroup>

      <SettingsGroup
        title={t('profile.changePassword')}
        description={t('profile.changePasswordDescription')}
      >
        <form
          className="py-4"
          action={async (formData) => {
            const result = await changePassword(formData)
            if (result?.error) {
              const msg =
                '_form' in result.error
                  ? result.error._form[0]
                  : result.error.currentPassword?.[0] ||
                    result.error.newPassword?.[0] ||
                    result.error.confirmPassword?.[0] ||
                    t('profile.passwordChangeFailed')
              toast.error(msg)
            } else {
              toast.success(t('profile.passwordChangeSuccess'))
            }
          }}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                {
                  name: 'currentPassword',
                  label: t('profile.currentPassword'),
                  auto: 'current-password',
                  min: undefined,
                },
                {
                  name: 'newPassword',
                  label: t('profile.newPassword'),
                  auto: 'new-password',
                  min: MIN_PASSWORD_LENGTH,
                },
                {
                  name: 'confirmPassword',
                  label: t('profile.confirmPassword'),
                  auto: 'new-password',
                  min: MIN_PASSWORD_LENGTH,
                },
              ] as const
            ).map((f) => (
              <div key={f.name} className="space-y-1.5">
                <label
                  htmlFor={`profile-${f.name}`}
                  className="block text-[13px] font-medium text-foreground"
                >
                  {f.label}
                </label>
                <Input
                  id={`profile-${f.name}`}
                  name={f.name}
                  type="password"
                  required
                  minLength={f.min}
                  autoComplete={f.auto}
                  className="h-9 rounded-lg"
                />
              </div>
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <Button type="submit" variant="outline" className="h-9 rounded-full px-4">
              {t('profile.updatePassword')}
            </Button>
          </div>
        </form>
      </SettingsGroup>

      <div>
        <Button
          type="button"
          variant="outline"
          onClick={() => performSignOut('/login')}
          className="h-9 rounded-full px-4 text-destructive hover:text-destructive"
        >
          <LogOut className="size-3.5" />
          {t('sidebar.signOut')}
        </Button>
      </div>
    </div>
  )
}
