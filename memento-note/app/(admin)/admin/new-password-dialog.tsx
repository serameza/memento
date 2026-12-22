'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { resetUserPassword } from '@/app/actions/admin'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useLanguage } from '@/lib/i18n'

/** Asks before replacing the password of an account, then shows the new one, once. */
export function NewPasswordDialog({
  user,
  onClose,
}: {
  user: { id: string; email: string }
  onClose: () => void
}) {
  const { t } = useLanguage()
  const [password, setPassword] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const replacePassword = async () => {
    setBusy(true)
    try {
      setPassword((await resetUserPassword(user.id)).password)
    } catch {
      toast.error(t('admin.users.newPasswordFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="[overflow-wrap:anywhere]">
            {t('admin.users.newPasswordTitle', { email: user.email })}
          </DialogTitle>
          <DialogDescription>
            {password ? t('admin.users.newPasswordHint') : t('admin.users.newPasswordDescription')}
          </DialogDescription>
        </DialogHeader>
        {password && (
          <output
            dir="ltr"
            className="select-all rounded-xl border border-border bg-muted px-4 py-3 text-center font-mono text-lg text-foreground"
          >
            {password}
          </output>
        )}
        <DialogFooter>
          {password ? (
            <Button variant="ink" className="px-4" onClick={onClose}>
              {t('common.close')}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={onClose} disabled={busy}>
                {t('common.cancel')}
              </Button>
              <Button variant="ink" className="px-4" onClick={replacePassword} disabled={busy}>
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {t('admin.users.newPassword')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
