'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Plus } from 'lucide-react'
import { createUser } from '@/app/actions/admin'
import { MIN_PASSWORD_LENGTH } from '@/lib/auth/password'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { SettingsSelect } from '@/components/settings/settings-rows'

const labelClass = 'text-[13px] font-medium text-foreground'

export function CreateUserDialog() {
  const [open, setOpen] = useState(false)
  const { t } = useLanguage()

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ink" className="px-3.5">
          <Plus aria-hidden /> {t('admin.users.addUser')}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t('admin.users.createUser')}</DialogTitle>
          <DialogDescription>{t('admin.users.createUserDescription')}</DialogDescription>
        </DialogHeader>
        <form
          action={async (formData) => {
            const result = await createUser(formData)
            if (result?.error) {
              toast.error(t('admin.users.createFailed'))
            } else {
              toast.success(t('admin.users.createSuccess'))
              setOpen(false)
            }
          }}
          className="grid gap-4 pt-2"
        >
          <div className="grid gap-1.5">
            <label htmlFor="name" className={labelClass}>
              {t('admin.users.name')}
            </label>
            <Input id="name" name="name" required />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="email" className={labelClass}>
              {t('admin.users.email')}
            </label>
            <Input id="email" name="email" type="email" required />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="password" className={labelClass}>
              {t('admin.users.password')}
            </label>
            <Input
              id="password"
              name="password"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="role" className={labelClass}>
              {t('admin.users.role')}
            </label>
            <SettingsSelect id="role" name="role" className="sm:w-full">
              <option value="USER">{t('admin.users.roles.user')}</option>
              <option value="ADMIN">{t('admin.users.roles.admin')}</option>
            </SettingsSelect>
          </div>
          <DialogFooter>
            <Button type="submit" variant="ink" className="px-4">
              {t('admin.users.createUser')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
