'use client'

import { useState, useEffect, type ReactNode } from 'react'
import { Loader2, RefreshCw, CalendarDays, Mail, BookOpen } from 'lucide-react'
import { toast } from 'sonner'
import { SettingsHelpBox } from '@/components/settings/settings-help-box'
import { useLanguage } from '@/lib/i18n'
import { usePlural } from '@/lib/i18n/use-plural'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { SettingsGroup, SettingsPill } from '@/components/settings/settings-rows'

export default function IntegrationsPage() {
  const { t, language } = useLanguage()
  const tp = usePlural()
  // ── Readwise ───────────────────────────────────────────────────────────
  const [rwToken, setRwToken] = useState('')
  const [rwConnected, setRwConnected] = useState(false)
  const [rwSyncing, setRwSyncing] = useState(false)
  const [rwConnecting, setRwConnecting] = useState(false)
  const [rwLastSync, setRwLastSync] = useState<{ created: number; updated: number } | null>(null)

  // ── Google Calendar ────────────────────────────────────────────────────
  const [calConnected, setCalConnected] = useState(false)
  const [calLoading, setCalLoading] = useState(true)
  const [calEvents, setCalEvents] = useState<any[]>([])
  const [calFetching, setCalFetching] = useState(false)

  // ── Gmail ────────────────────────────────────────────────────────────
  const [gmailConnected, setGmailConnected] = useState(false)
  const [gmailLoading, setGmailLoading] = useState(true)
  const [gmailRecent, setGmailRecent] = useState(0)
  const [gmailScanning, setGmailScanning] = useState(false)

  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      fetch('/api/integrations/readwise').then((r) => r.json()),
      fetch('/api/integrations/calendar').then((r) => r.json()),
      fetch('/api/integrations/gmail').then((r) => r.json()),
    ])
      .then(([rw, cal, gmail]) => {
        setRwConnected(rw.connected)
        setCalConnected(cal.connected)
        setGmailConnected(gmail.connected)
        setGmailRecent(gmail.recentCaptures ?? 0)
      })
      .finally(() => {
        setLoading(false)
        setCalLoading(false)
        setGmailLoading(false)
      })

    // Handle redirect params
    const params = new URLSearchParams(window.location.search)
    if (params.get('connected') === 'calendar') {
      setCalConnected(true)
      toast.success(t('integrations.calendarConnected'))
      window.history.replaceState({}, '', '/settings/integrations')
    }
    if (params.get('connected') === 'gmail') {
      setGmailConnected(true)
      toast.success(t('integrations.gmail.connected'))
      window.history.replaceState({}, '', '/settings/integrations')
    }
    if (params.get('error')) {
      toast.error(t('integrations.errorWith', { error: params.get('error') || '' }))
      window.history.replaceState({}, '', '/settings/integrations')
    }
  }, [t])

  // ── Readwise handlers ──────────────────────────────────────────────────
  const handleRwConnect = async () => {
    if (!rwToken.trim()) return
    setRwConnecting(true)
    try {
      const res = await fetch('/api/integrations/readwise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rwToken.trim() }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || t('integrations.readwiseError'))
        return
      }
      setRwConnected(true)
      setRwToken('')
      setRwLastSync({ created: data.created, updated: data.updated })
      toast.success(
        t('integrations.readwiseConnected', { created: data.created, updated: data.updated }),
      )
    } catch {
      toast.error(t('integrations.readwiseConnectError'))
    } finally {
      setRwConnecting(false)
    }
  }

  const handleRwSync = async () => {
    setRwSyncing(true)
    try {
      const res = await fetch('/api/integrations/readwise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || t('integrations.syncError'))
        return
      }
      setRwLastSync({ created: data.created, updated: data.updated })
      toast.success(
        t('integrations.readwiseSynced', { created: data.created, updated: data.updated }),
      )
    } catch {
      toast.error(t('integrations.syncFailed'))
    } finally {
      setRwSyncing(false)
    }
  }

  const handleRwDisconnect = async () => {
    await fetch('/api/integrations/readwise', { method: 'DELETE' })
    setRwConnected(false)
    toast.success(t('integrations.readwiseDisconnected'))
  }

  // ── Calendar handlers ──────────────────────────────────────────────────
  const handleCalConnect = () => {
    // A full navigation is required: the API route redirects to the OAuth provider.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/api/integrations/calendar?connect=1')
  }

  const handleCalFetchEvents = async () => {
    setCalFetching(true)
    try {
      const res = await fetch('/api/integrations/calendar?events=1')
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || t('common.error'))
        return
      }
      setCalEvents(data.events ?? [])
      if (data.events.length === 0) toast.info(t('integrations.noEvents'))
    } catch {
      toast.error(t('integrations.eventsLoadError'))
    } finally {
      setCalFetching(false)
    }
  }

  const handleCreateMeetingNote = async (event: any) => {
    const res = await fetch('/api/integrations/calendar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId: event.id, summary: event.summary, start: event.start }),
    })
    const data = await res.json()
    if (data.success) {
      toast.success(t('integrations.meetingNoteCreated', { summary: event.summary }), {
        action: {
          label: t('integrations.open'),
          // Full load so the home page opens the new note from fresh data.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          onClick: () => window.location.assign(`/home?openNote=${data.note.id}`),
        },
      })
    } else {
      toast.error(t('integrations.createNoteError'))
    }
  }

  const handleCalDisconnect = async () => {
    await fetch('/api/integrations/calendar', { method: 'DELETE' })
    setCalConnected(false)
    setCalEvents([])
    toast.success(t('integrations.calendarDisconnected'))
  }

  // ── Gmail handlers ─────────────────────────────────────────────────────
  const handleGmailConnect = () => {
    // A full navigation is required: the API route redirects to the OAuth provider.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/api/integrations/gmail?connect=1')
  }

  const handleGmailScan = async () => {
    setGmailScanning(true)
    try {
      const res = await fetch('/api/integrations/gmail?scan=1')
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || t('common.error'))
        return
      }
      setGmailRecent((prev) => prev + (data.created ?? 0))
      toast.success(tp('integrations.gmail.scanDone', data.created ?? 0))
    } catch {
      toast.error(t('integrations.gmailScanError'))
    } finally {
      setGmailScanning(false)
    }
  }

  const handleGmailDisconnect = async () => {
    await fetch('/api/integrations/gmail', { method: 'DELETE' })
    setGmailConnected(false)
    setGmailRecent(0)
    toast.success(t('integrations.gmail.disconnected'))
  }

  const disconnectClass = 'rounded-full text-muted-foreground hover:text-destructive'
  const pillLabels = {
    connected: t('integrations.connected'),
    notConnected: t('integrations.notConnected'),
  }

  return (
    <div className="space-y-12">
      <SettingsGroup
        bare
        title={t('settings.integrationsTitle')}
        description={t('settings.integrationsDesc')}
      >
        <div className="space-y-3">
          {/* Gmail: hidden from the interface (Google security audit required, out of target).
              The card only stays for accounts that are already connected, so they can disconnect. */}
          {gmailConnected && (
            <IntegrationCard
              icon={<Mail />}
              name={t('integrations.gmail.title')}
              description={t('integrations.gmail.description')}
              connected={gmailConnected}
              pending={gmailLoading}
              labels={pillLabels}
              actions={
                !gmailConnected ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full px-3"
                    onClick={handleGmailConnect}
                    disabled={gmailLoading}
                  >
                    {t('integrations.gmail.connect')}
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full px-3"
                      onClick={handleGmailScan}
                      disabled={gmailScanning}
                    >
                      {gmailScanning ? (
                        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <RefreshCw className="size-3.5" />
                      )}
                      {t('integrations.gmail.scanNow')}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleGmailDisconnect}
                      className={disconnectClass}
                    >
                      {t('integrations.gmail.disconnect')}
                    </Button>
                  </>
                )
              }
            >
              {!gmailConnected && !gmailLoading && (
                <SettingsHelpBox
                  variant="inline"
                  title={t('integrations.gmail.helpTitle')}
                  steps={[
                    { text: t('integrations.gmail.helpStep1') },
                    { text: t('integrations.gmail.helpStep2') },
                    { text: t('integrations.gmail.helpStep3') },
                    { text: t('integrations.gmail.helpStep4') },
                  ]}
                />
              )}
              {gmailConnected && gmailRecent > 0 && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {tp('integrations.gmail.recentCaptures', gmailRecent)}
                </p>
              )}
            </IntegrationCard>
          )}

          {/* Google Calendar */}
          <IntegrationCard
            icon={<CalendarDays />}
            name="Google Calendar"
            description={t('integrations.calendarDesc')}
            connected={calConnected}
            pending={calLoading}
            labels={pillLabels}
            actions={
              !calConnected ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full px-3"
                  onClick={handleCalConnect}
                  disabled={calLoading}
                >
                  {t('integrations.connectCalendar')}
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full px-3"
                    onClick={handleCalFetchEvents}
                    disabled={calFetching}
                  >
                    {calFetching ? (
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <CalendarDays className="size-3.5" />
                    )}
                    {t('integrations.todayEvents')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleCalDisconnect}
                    className={disconnectClass}
                  >
                    {t('integrations.disconnect')}
                  </Button>
                </>
              )
            }
          >
            {!calConnected && !calLoading && (
              <SettingsHelpBox
                variant="inline"
                title={t('integrations.calendarInfo')}
                steps={[
                  { text: t('integrations.calendarHelpStep1') },
                  { text: t('integrations.calendarHelpStep2') },
                  { text: t('integrations.calendarHelpStep3') },
                  { text: t('integrations.calendarHelpStep4') },
                ]}
              />
            )}
            {calEvents.length > 0 && (
              <ul className="divide-y divide-border rounded-xl bg-surface-subtle px-3.5">
                {calEvents.map((ev) => (
                  <li key={ev.id} className="group flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {ev.summary}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground tabular-nums">
                        {ev.start
                          ? new Date(ev.start).toLocaleTimeString(language, {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCreateMeetingNote(ev)}
                      className="shrink-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100"
                    >
                      {t('integrations.addNote')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </IntegrationCard>

          {/* Readwise */}
          <IntegrationCard
            icon={<BookOpen />}
            name="Readwise"
            description={t('integrations.readwiseDesc')}
            connected={rwConnected}
            pending={loading}
            labels={pillLabels}
            actions={
              rwConnected ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full px-3"
                    onClick={handleRwSync}
                    disabled={rwSyncing}
                  >
                    {rwSyncing ? (
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    {t('integrations.syncNow')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleRwDisconnect}
                    className={disconnectClass}
                  >
                    {t('integrations.disconnect')}
                  </Button>
                </>
              ) : null
            }
          >
            {!rwConnected && !loading && (
              <div className="flex gap-2">
                <Input
                  type="password"
                  dir="ltr"
                  value={rwToken}
                  onChange={(e) => setRwToken(e.target.value)}
                  placeholder={t('integrations.readwiseTokenPlaceholder')}
                  aria-label={t('integrations.readwiseTokenPlaceholder')}
                  className="h-9 min-w-0 flex-1 rounded-lg"
                  onKeyDown={(e) => e.key === 'Enter' && handleRwConnect()}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleRwConnect}
                  disabled={!rwToken.trim() || rwConnecting}
                  className="h-9 rounded-full px-4"
                >
                  {rwConnecting ? (
                    <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                  ) : null}
                  {t('integrations.connect')}
                </Button>
              </div>
            )}
            {rwLastSync && (
              <p className="text-xs text-muted-foreground tabular-nums">
                {t('integrations.lastSync')}{' '}
                <span className="font-medium text-foreground">{rwLastSync.created}</span>{' '}
                {t('integrations.createdLabel')},{' '}
                <span className="font-medium text-foreground">{rwLastSync.updated}</span>{' '}
                {t('integrations.updatedLabel')}
              </p>
            )}
            <SettingsHelpBox
              variant="inline"
              title={t('integrations.readwiseInfo')}
              steps={[
                {
                  text: t('integrations.readwiseHelpStep1'),
                  link: {
                    label: 'readwise.io/access_token',
                    href: 'https://readwise.io/access_token',
                  },
                },
                { text: t('integrations.readwiseHelpStep2') },
                { text: t('integrations.readwiseHelpStep3') },
                { text: t('integrations.readwiseHelpStep4') },
                { text: t('integrations.readwiseHelpStep5') },
              ]}
            />
          </IntegrationCard>
        </div>
      </SettingsGroup>
    </div>
  )
}

/** One card per service: icon tile, serif name, state pill, actions, then details. */
function IntegrationCard({
  icon,
  name,
  description,
  connected,
  pending,
  labels,
  actions,
  children,
}: {
  icon: ReactNode
  name: string
  description: string
  connected: boolean
  pending?: boolean
  labels: { connected: string; notConnected: string }
  actions?: ReactNode
  children?: ReactNode
}) {
  const hasChildren = Array.isArray(children) ? children.some(Boolean) : !!children
  return (
    <section
      className={cn(
        'rounded-2xl border bg-card p-4 sm:p-5',
        connected ? 'border-border shadow-warm' : 'border-border',
      )}
    >
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-foreground [&_svg]:size-[18px]"
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="font-serif text-xl font-normal leading-tight text-foreground">{name}</h3>
            {pending ? (
              <Loader2
                className="size-3.5 animate-spin text-muted-foreground motion-reduce:animate-none"
                aria-hidden
              />
            ) : (
              <SettingsPill dot tone={connected ? 'success' : 'neutral'}>
                {connected ? labels.connected : labels.notConnected}
              </SettingsPill>
            )}
          </div>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{description}</p>
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-1.5 max-sm:w-full max-sm:ps-14">
            {actions}
          </div>
        ) : null}
      </div>
      {hasChildren ? <div className="mt-3 space-y-2.5 sm:ps-14">{children}</div> : null}
    </section>
  )
}
