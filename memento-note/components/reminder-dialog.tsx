'use client'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useState, useEffect, useMemo } from 'react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'

interface ReminderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentReminder: Date | null
  onSave: (date: Date) => void
  onRemove: () => void
}

export function ReminderDialog({
  open,
  onOpenChange,
  currentReminder,
  onSave,
  onRemove,
}: ReminderDialogProps) {
  const { t, language } = useLanguage()
  const [reminderDate, setReminderDate] = useState('')
  const [reminderTime, setReminderTime] = useState('')

  useEffect(() => {
    if (open) {
      if (currentReminder) {
        const date = new Date(currentReminder)
        setReminderDate(date.toISOString().split('T')[0])
        setReminderTime(date.toTimeString().slice(0, 5))
      } else {
        const tomorrow = new Date(Date.now() + 86400000)
        setReminderDate(tomorrow.toISOString().split('T')[0])
        setReminderTime('09:00')
      }
    }
  }, [open, currentReminder])

  const handleSave = () => {
    if (!reminderDate || !reminderTime) return

    const dateTimeString = `${reminderDate}T${reminderTime}`
    const date = new Date(dateTimeString)

    if (!isNaN(date.getTime())) {
      onSave(date)
      onOpenChange(false)
    }
  }

  /** The chosen moment, written out in the user's language (display only). */
  const preview = useMemo(() => {
    if (!reminderDate || !reminderTime) return null
    const date = new Date(`${reminderDate}T${reminderTime}`)
    if (isNaN(date.getTime())) return null
    return date.toLocaleString(language, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    })
  }, [reminderDate, reminderTime, language])

  const fieldClass = 'h-10 w-full rounded-xl bg-background px-3.5 font-mono text-sm tabular-nums'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="gap-0 rounded-[20px] border-border bg-card p-6 shadow-[0_28px_70px_-24px_rgb(36_30_24/0.38),0_2px_8px_-2px_rgb(36_30_24/0.08)] sm:max-w-md sm:p-7 dark:shadow-[0_28px_70px_-24px_rgb(0_0_0/0.75)]"
        onInteractOutside={(event) => {
          const target = event.target as HTMLElement

          const isSonnerElement =
            target.closest('[data-sonner-toast]') ||
            target.closest('[data-sonner-toaster]') ||
            target.closest('[data-icon]') ||
            target.closest('[data-content]') ||
            target.closest('[data-description]') ||
            target.closest('[data-title]') ||
            target.closest('[data-button]')

          if (isSonnerElement) {
            event.preventDefault()
            return
          }

          if (target.getAttribute('data-sonner-toaster') !== null) {
            event.preventDefault()
            return
          }
        }}
      >
        <DialogHeader className="text-start sm:text-start">
          <DialogTitle className="pe-8 font-serif text-[28px] font-normal leading-[1.1] tracking-[-0.02em] sm:text-[32px]">
            {t('reminder.setReminder')}
          </DialogTitle>
          {/* The chosen date, written out in full */}
          <DialogDescription
            className={cn(
              'mt-1.5 min-h-[1.45em] font-serif text-[19px] leading-[1.45] text-body-ink first-letter:uppercase',
              !preview && 'invisible',
            )}
          >
            {preview ?? ' '}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-4 py-6 sm:grid-cols-[1.4fr_1fr]">
          <div>
            <label
              htmlFor="reminder-date"
              className="mb-2 block text-[13px] font-medium text-foreground"
            >
              {t('reminder.reminderDate')}
            </label>
            <Input
              id="reminder-date"
              type="date"
              value={reminderDate}
              onChange={(e) => setReminderDate(e.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label
              htmlFor="reminder-time"
              className="mb-2 block text-[13px] font-medium text-foreground"
            >
              {t('reminder.reminderTime')}
            </label>
            <Input
              id="reminder-time"
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className={fieldClass}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {currentReminder && (
              <Button
                variant="ghost"
                onClick={() => {
                  onRemove()
                  onOpenChange(false)
                }}
                className="h-[38px] rounded-full px-3 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                {t('reminder.removeReminder')}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-[38px] rounded-full px-4 text-muted-foreground"
            >
              {t('reminder.cancel')}
            </Button>
            <Button variant="ink" onClick={handleSave} className="h-[38px] px-5">
              {t('reminder.save')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
