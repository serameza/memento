'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  Bell,
  Check,
  X,
  Clock,
  AlertCircle,
  Circle,
  Bot,
  Download,
  Pencil,
  Presentation,
  Wind,
  Scissors,
} from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  getPendingShareRequests,
  respondToShareRequest,
  getNotesWithReminders,
  toggleReminderDone,
} from '@/app/actions/notes'
import { getPendingBrainstormShares, respondToBrainstormShare } from '@/app/actions/brainstorm'
import {
  getUnreadNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  type AppNotification,
} from '@/app/actions/notifications'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { notifyNewVersion } from '@/lib/new-version-toast'
import { useLanguage } from '@/lib/i18n'
import { useOptionalNotebooks } from '@/context/notebooks-context'
import { getNotebookHue, INBOX_HUE } from '@/lib/theme/notebook-colors'
import { textDirection } from '@/lib/i18n/languages'

interface ShareRequest {
  id: string
  status: string
  permission: string
  createdAt: Date
  note: {
    id: string
    title: string | null
    content: string
    color: string
    createdAt: Date
  }
  sharer: {
    id: string
    name: string | null
    email: string
    image: string | null
  }
}

interface ReminderNote {
  id: string
  notebookId?: string | null
  title: string | null
  content: string
  reminder: Date | string | null
  isReminderDone: boolean
}

export function NotificationPanel({ variant = 'icon' }: { variant?: 'icon' | 'shell' } = {}) {
  const { t, language } = useLanguage()
  const router = useRouter()
  // Also mounted in the admin sidebar, where there is no notebooks provider.
  const notebooks = useOptionalNotebooks()?.notebooks ?? []
  const [requests, setRequests] = useState<ShareRequest[]>([])
  const [brainstormShares, setBrainstormShares] = useState<any[]>([])
  const [reminders, setReminders] = useState<ReminderNote[]>([])
  const [appNotifications, setAppNotifications] = useState<AppNotification[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [open, setOpen] = useState(false)
  // In the sidebar (desktop), the panel opens beside it, in the canvas, so it hides neither the
  // navigation nor the title of the page. In the mobile drawer it stays under the bell.
  const [besideSidebar, setBesideSidebar] = useState(false)
  useEffect(() => {
    if (variant !== 'shell') return
    const mq = window.matchMedia('(min-width: 768px)')
    const sync = () => setBesideSidebar(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [variant])
  const isRtl = textDirection(language) === 'rtl'

  /** The server was updated: every call of this tab fails until the page is reloaded. */
  const outdatedRef = useRef(false)

  const loadData = useCallback(async () => {
    if (outdatedRef.current) return
    setIsLoading(true)
    try {
      const [shareData, brainstormData, reminderData, notifData] = await Promise.all([
        getPendingShareRequests(),
        getPendingBrainstormShares(),
        getNotesWithReminders(),
        getUnreadNotifications(),
      ])
      setRequests(shareData as any)
      setBrainstormShares((brainstormData as any) || [])
      setReminders((reminderData as any) || [])
      setAppNotifications(notifData || [])
    } catch (error: any) {
      outdatedRef.current = notifyNewVersion(error, t)
      if (!outdatedRef.current) console.error('Failed to load notifications:', error)
    } finally {
      setIsLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadData()
    // A hidden tab does not poll: it catches up when it gets the focus back.
    const interval = setInterval(() => {
      if (!document.hidden) loadData()
    }, 30000)
    const onFocus = () => loadData()
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
    }
  }, [loadData])

  const now = new Date()
  const activeReminders = reminders.filter((r) => !r.isReminderDone && r.reminder)
  const overdueReminders = activeReminders.filter((r) => new Date(r.reminder!) < now)
  const upcomingReminders = activeReminders.filter((r) => new Date(r.reminder!) >= now)

  const pendingCount =
    requests.length + brainstormShares.length + overdueReminders.length + appNotifications.length

  const handleAccept = async (shareId: string) => {
    try {
      await respondToShareRequest(shareId, 'accept')
      setRequests((prev) => prev.filter((r) => r.id !== shareId))
      toast.success(t('notification.accepted'), {
        description: t('collaboration.nowHasAccess', { name: 'Note' }),
        duration: 3000,
      })
      setOpen(false)
    } catch (error: any) {
      toast.error(error.message || t('general.error'))
    }
  }

  const handleDecline = async (shareId: string) => {
    try {
      await respondToShareRequest(shareId, 'decline')
      setRequests((prev) => prev.filter((r) => r.id !== shareId))
      toast.info(t('notification.declined'))
      if (requests.length <= 1) setOpen(false)
    } catch (error: any) {
      toast.error(error.message || t('general.error'))
    }
  }

  const handleToggleReminder = async (noteId: string, done: boolean) => {
    try {
      await toggleReminderDone(noteId, done)
      setReminders((prev) =>
        prev.map((r) => (r.id === noteId ? { ...r, isReminderDone: done } : r)),
      )
    } catch {
      toast.error(t('general.error'))
    }
  }

  const handleMarkNotifRead = async (notifId: string) => {
    await markNotificationRead(notifId)
    setAppNotifications((prev) => prev.filter((n) => n.id !== notifId))
  }

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead()
    setAppNotifications([])
  }

  const handleAcceptBrainstorm = async (shareId: string) => {
    try {
      await respondToBrainstormShare(shareId, 'accept')
      setBrainstormShares((prev) => prev.filter((s) => s.id !== shareId))
      toast.success(t('notification.accepted'))
      setOpen(false)
    } catch (error: any) {
      toast.error(error.message || t('general.error'))
    }
  }

  const handleDeclineBrainstorm = async (shareId: string) => {
    try {
      await respondToBrainstormShare(shareId, 'decline')
      setBrainstormShares((prev) => prev.filter((s) => s.id !== shareId))
      toast.info(t('notification.declined'))
      if (brainstormShares.length <= 1) setOpen(false)
    } catch (error: any) {
      toast.error(error.message || t('general.error'))
    }
  }

  const hasContent =
    requests.length > 0 ||
    brainstormShares.length > 0 ||
    activeReminders.length > 0 ||
    appNotifications.length > 0

  // Relative time in the user's language (Intl covers all 15 locales).
  const relativeTime = (value: Date | string) => {
    const diff = (new Date(value).getTime() - Date.now()) / 1000
    const abs = Math.abs(diff)
    const rtf = new Intl.RelativeTimeFormat(language, { numeric: 'auto' })
    if (abs < 60) return rtf.format(Math.round(diff), 'second')
    if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
    if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
    if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day')
    return new Date(value).toLocaleDateString(language, { day: 'numeric', month: 'short' })
  }

  const notifTone = (type: string) =>
    type === 'agent_failure' ? 'text-destructive' : 'text-muted-foreground'

  /** Notebook dot of a reminder's note (inbox: neutral). */
  const reminderHue = (note: ReminderNote) => {
    const nb = note.notebookId ? notebooks.find((n) => n.id === note.notebookId) : undefined
    return nb ? getNotebookHue(nb) : INBOX_HUE
  }

  // Rows separated by a rule, serif titles, mono meta, pill actions.
  const rowClass =
    'group relative flex items-start gap-3 px-4 py-3.5 transition-colors duration-150 ease-out hover:bg-accent/60 motion-reduce:transition-none after:pointer-events-none after:absolute after:inset-x-4 after:bottom-0 after:h-px after:bg-border last:after:hidden'
  const kindClass = 'text-xs text-muted-foreground'
  const titleClass =
    'mt-0.5 line-clamp-2 break-words font-serif text-[17px] leading-[1.25] text-foreground [overflow-wrap:anywhere]'
  const metaClass = 'mt-1 font-mono text-xs tabular-nums text-muted-foreground'
  const dismissClass =
    'flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity duration-150 hover:bg-background hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 motion-reduce:transition-none'
  const smallBtn =
    'inline-flex h-7 items-center justify-center gap-1 rounded-full px-3 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
  const ghostBtn = cn(smallBtn, 'text-muted-foreground hover:bg-accent hover:text-foreground')
  const primaryBtn = cn(smallBtn, 'bg-foreground text-background hover:bg-foreground/85')

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t('notification.notifications')}
          className={
            variant === 'shell'
              ? 'relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-shell-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
              : 'relative p-1.5 text-muted-foreground hover:text-foreground transition-all hover:bg-black/5 dark:hover:bg-white/10 rounded-lg border border-transparent hover:border-border'
          }
        >
          <Bell
            className={
              variant === 'shell'
                ? 'h-[15px] w-[15px]'
                : 'h-4 w-4 transition-transform duration-200 hover:scale-110'
            }
            aria-hidden
          />
          {pendingCount > 0 &&
            (variant === 'shell' ? (
              <span
                className="absolute end-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-brand-accent"
                aria-label={String(pendingCount)}
              />
            ) : (
              <span className="absolute -top-1 -end-1 h-4 w-4 flex items-center justify-center rounded-full text-brand-accent-foreground text-xs font-bold border-2 border-background shadow-sm bg-brand-accent">
                {pendingCount > 9 ? '9+' : pendingCount}
              </span>
            ))}
        </button>
      </PopoverTrigger>

      <PopoverContent
        side={
          variant === 'shell' ? (besideSidebar ? (isRtl ? 'left' : 'right') : 'bottom') : undefined
        }
        align={variant === 'shell' && besideSidebar ? 'start' : 'end'}
        sideOffset={variant === 'shell' && besideSidebar ? 18 : undefined}
        alignOffset={variant === 'shell' && besideSidebar ? -4 : undefined}
        className="w-[min(24rem,calc(100vw-1rem))] overflow-hidden rounded-2xl border-border bg-card p-0 shadow-[0_24px_60px_-22px_rgb(36_30_24/0.34),0_2px_8px_-2px_rgb(36_30_24/0.08)] dark:shadow-[0_24px_60px_-22px_rgb(0_0_0/0.75)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border py-3 ps-4 pe-2">
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-[22px] leading-none text-foreground">
              {t('notification.notifications')}
            </span>
            {pendingCount > 0 && (
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {pendingCount}
              </span>
            )}
          </div>
          {appNotifications.length > 0 && (
            <button type="button" onClick={handleMarkAllRead} className={ghostBtn}>
              <Check className="size-3.5" aria-hidden />
              {t('notification.markAllRead')}
            </button>
          )}
        </div>

        {isLoading && !hasContent ? (
          <div className="flex justify-center py-10" aria-busy="true">
            <div className="size-4 animate-spin rounded-full border-2 border-border border-t-muted-foreground motion-reduce:animate-none" />
          </div>
        ) : !hasContent ? (
          <div className="px-6 py-10 text-center">
            <p className="font-serif text-lg text-foreground">
              {t('notification.noNotifications')}
            </p>
            <p className="mx-auto mt-1 max-w-[16rem] text-[13px] text-muted-foreground">
              {t('appViews.notifications.emptyHint')}
            </p>
          </div>
        ) : (
          <div className="max-h-[28rem] overflow-y-auto">
            {/* ── App notifications (agents, system) ── */}
            {appNotifications.map((notif) => {
              const isSlides = notif.type === 'agent_slides_ready'
              const isCanvas = notif.type === 'agent_canvas_ready'
              const canvasId = notif.relatedId
              const Icon = isSlides
                ? Presentation
                : isCanvas
                  ? Pencil
                  : notif.type.startsWith('brainstorm')
                    ? Wind
                    : notif.type === 'clip'
                      ? Scissors
                      : notif.type.startsWith('agent')
                        ? Bot
                        : AlertCircle
              const kind =
                notif.type === 'agent_slides_ready'
                  ? t('notification.slidesReady')
                  : notif.type === 'agent_canvas_ready'
                    ? t('notification.canvasReady')
                    : notif.type === 'agent_success'
                      ? t('notification.agentSuccess')
                      : notif.type === 'agent_failure'
                        ? t('notification.agentFailed')
                        : notif.type === 'brainstorm_invite'
                          ? t('notification.brainstormInvite')
                          : notif.type === 'brainstorm_joined'
                            ? t('notification.brainstormJoined')
                            : notif.type === 'clip'
                              ? t('notification.clipSaved')
                              : notif.type === 'system'
                                ? t('notification.systemNotification')
                                : null

              return (
                <div key={notif.id} className={rowClass}>
                  <Icon className={cn('mt-1 size-4 shrink-0', notifTone(notif.type))} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      disabled={!notif.actionUrl}
                      className="block w-full text-start focus-visible:outline-none disabled:cursor-default after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                      onClick={() => {
                        if (notif.actionUrl) {
                          handleMarkNotifRead(notif.id)
                          setOpen(false)
                          router.push(notif.actionUrl)
                        }
                      }}
                    >
                      {kind && (
                        <span
                          className={cn(
                            kindClass,
                            notif.type === 'agent_failure' && 'text-destructive',
                          )}
                        >
                          {kind}
                        </span>
                      )}
                      <p className={titleClass}>{notif.title}</p>
                      {notif.message && (
                        <p className="mt-1 line-clamp-2 text-[13px] leading-[1.5] text-muted-foreground">
                          {notif.message}
                        </p>
                      )}
                      <p className={metaClass}>{relativeTime(notif.createdAt)}</p>
                    </button>

                    {isSlides && canvasId && (
                      <button
                        type="button"
                        onClick={async () => {
                          handleMarkNotifRead(notif.id)
                          try {
                            const res = await fetch(`/api/canvas?id=${canvasId}`)
                            const data = await res.json()
                            if (!data.canvas?.data) throw new Error()
                            const parsed = JSON.parse(data.canvas.data)
                            if (!parsed.base64) throw new Error()
                            const bytes = Uint8Array.from(atob(parsed.base64), (c) =>
                              c.charCodeAt(0),
                            )
                            const blob = new Blob([bytes], {
                              type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                            })
                            const url = URL.createObjectURL(blob)
                            const a = document.createElement('a')
                            a.href = url
                            a.download =
                              parsed.filename || `${data.canvas.name || 'presentation'}.pptx`
                            document.body.appendChild(a)
                            a.click()
                            document.body.removeChild(a)
                            URL.revokeObjectURL(url)
                          } catch {
                            toast.error(t('notification.downloadFailed'))
                          }
                        }}
                        className={cn(primaryBtn, 'relative z-10 mt-2')}
                      >
                        <Download className="size-3.5" aria-hidden />
                        {t('notification.downloadPptx')}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleMarkNotifRead(notif.id)
                    }}
                    className={cn(dismissClass, 'relative z-10')}
                    aria-label={t('appViews.notifications.dismiss')}
                    title={t('appViews.notifications.dismiss')}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </div>
              )
            })}

            {/* ── Overdue reminders ── */}
            {overdueReminders.map((note) => (
              <div key={note.id} className={rowClass}>
                <button
                  type="button"
                  onClick={() => handleToggleReminder(note.id, true)}
                  className="mt-1 shrink-0 rounded-full text-warning transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  title={t('reminders.markDone')}
                  aria-label={t('reminders.markDone')}
                >
                  <Circle className="size-4" aria-hidden />
                </button>
                <div className="min-w-0 flex-1">
                  <span className={cn(kindClass, 'text-warning')}>{t('reminders.overdue')}</span>
                  <p className={titleClass} dir="auto">
                    {note.title || t('notification.untitled')}
                  </p>
                  {note.reminder && (
                    <p className={cn(metaClass, 'flex items-center gap-1.5')}>
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-[3px]"
                        style={{ background: reminderHue(note).solid }}
                      />
                      {relativeTime(note.reminder)}
                    </p>
                  )}
                </div>
              </div>
            ))}

            {/* ── Upcoming reminders ── */}
            {upcomingReminders.slice(0, 5).map((note) => (
              <div key={note.id} className={rowClass}>
                <Clock className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <span className={kindClass}>{t('appViews.notifications.upcoming')}</span>
                  <p className={titleClass} dir="auto">
                    {note.title || t('notification.untitled')}
                  </p>
                  {note.reminder && (
                    <p className={cn(metaClass, 'flex items-center gap-1.5')}>
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-[3px]"
                        style={{ background: reminderHue(note).solid }}
                      />
                      {new Date(note.reminder).toLocaleDateString(language, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  )}
                </div>
              </div>
            ))}

            {/* ── Brainstorm share invites ── */}
            {brainstormShares.map((share) => (
              <div key={share.id} className={rowClass}>
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted font-serif text-base text-foreground"
                  aria-hidden
                >
                  {(share.sharer?.name || share.sharer?.email || '?')[0].toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <span className={kindClass}>{t('notification.brainstormInvite')}</span>
                  <p className={titleClass}>{share.sharer?.name || share.sharer?.email}</p>
                  <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                    {t('notification.brainstormShared')} «{' '}
                    {share.session?.seedIdea?.length > 35
                      ? share.session.seedIdea.substring(0, 35) + '…'
                      : share.session?.seedIdea}{' '}
                    »
                  </p>
                  <div className="mt-2.5 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAcceptBrainstorm(share.id)}
                      className={primaryBtn}
                    >
                      {t('notification.accept')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeclineBrainstorm(share.id)}
                      className={ghostBtn}
                    >
                      {t('notification.decline')}
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {/* ── Share requests ── */}
            {requests.map((request) => (
              <div key={request.id} className={rowClass}>
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted font-serif text-base text-foreground"
                  aria-hidden
                >
                  {(request.sharer.name || request.sharer.email)[0].toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <span className={kindClass}>{t('notification.shareLabel')}</span>
                  <p className={titleClass}>{request.sharer.name || request.sharer.email}</p>
                  <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                    {t('notification.shared', {
                      title: request.note.title || t('notification.untitled'),
                    })}
                  </p>
                  <div className="mt-2.5 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAccept(request.id)}
                      className={primaryBtn}
                    >
                      {t('notification.accept')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecline(request.id)}
                      className={ghostBtn}
                    >
                      {t('notification.decline')}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeReminders.length > 0 && (
          <div className="border-t border-border bg-surface-subtle px-4 py-2.5">
            <a
              href="/reminders"
              className="rounded-sm text-[13px] text-body-ink underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('reminders.viewAll')}
            </a>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
