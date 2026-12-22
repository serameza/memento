'use client'

import { useState } from 'react'
import { performSignOut } from '@/lib/auth-client'
import { Loader2, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface DeleteAccountDialogProps {
  userEmail: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DeleteAccountDialog({ userEmail, open, onOpenChange }: DeleteAccountDialogProps) {
  const { t } = useLanguage()
  const [inputEmail, setInputEmail] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)

  const isConfirmed = inputEmail === userEmail

  const handleDelete = async () => {
    if (!isConfirmed || isDeleting) return
    setIsDeleting(true)
    try {
      const response = await fetch('/api/user/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: userEmail }),
      })

      if (!response.ok) {
        throw new Error('Deletion failed')
      }

      toast.success(t('account.deleteAccount.successRedirect'))
      await performSignOut('/login?deleted=true')
    } catch {
      toast.error(t('account.deleteAccount.errorFailed'))
      setIsDeleting(false)
    }
  }

  const handleOpenChange = (v: boolean) => {
    if (isDeleting) return
    if (!v) setInputEmail('')
    onOpenChange(v)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg border-border bg-memento-paper dark:bg-background">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="p-2 bg-destructive/10 rounded-xl text-destructive border border-destructive/20 shrink-0">
              <ShieldAlert size={18} />
            </div>
            <DialogTitle className="font-reading text-xl text-ink">
              {t('account.deleteAccount.dialogTitle')}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-concrete leading-relaxed">
            {t('account.deleteAccount.dialogDescription')}
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 space-y-4">
          <div className="bg-destructive/60 border border-destructive/50 rounded-xl p-4 space-y-2">
            <p className="text-xs font-bold text-destructive">
              {t('account.deleteAccount.whatWillBeDeleted')}
            </p>
            <ul className="space-y-1">
              {[
                t('account.deleteAccount.item1'),
                t('account.deleteAccount.item2'),
                t('account.deleteAccount.item3'),
                t('account.deleteAccount.item4'),
                t('account.deleteAccount.item5'),
                t('account.deleteAccount.item7'),
              ].map((item, i) => (
                <li key={i} className="text-xs text-concrete flex items-start gap-2">
                  <span className="text-destructive mt-0.5 shrink-0">•</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-concrete block">
              {t('account.deleteAccount.dialogDescription')}
            </label>
            <input
              type="email"
              value={inputEmail}
              onChange={(e) => setInputEmail(e.target.value)}
              placeholder={t('account.deleteAccount.emailPlaceholder')}
              disabled={isDeleting}
              className="w-full px-4 py-2.5 bg-white/40 dark:bg-white/5 border border-border rounded-xl text-sm text-ink placeholder:text-concrete/60 focus:outline-none focus:ring-1 focus:ring-destructive/60 disabled:opacity-60"
              autoComplete="off"
              data-1p-ignore
            />
            <p className="text-xs text-concrete/70">{userEmail}</p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <button
            type="button"
            onClick={() => handleOpenChange(false)}
            disabled={isDeleting}
            className="px-5 py-2.5 text-xs font-bold text-concrete hover:text-ink transition-colors disabled:opacity-60"
          >
            {t('account.deleteAccount.cancelButton')}
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={!isConfirmed || isDeleting}
            className="px-6 py-2.5 bg-destructive text-destructive-foreground rounded-xl text-xs font-bold shadow-xl shadow-destructive/20 hover:scale-[1.02] active:scale-95 transition-all duration-300 disabled:opacity-50 disabled:pointer-events-none"
          >
            <span className="flex items-center gap-2">
              {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isDeleting
                ? t('account.deleteAccount.deleting')
                : t('account.deleteAccount.confirmButton')}
            </span>
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
