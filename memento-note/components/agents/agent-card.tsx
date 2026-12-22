'use client'

import { useState, useEffect, useRef } from 'react'
import { Play, Trash2, Loader2, Activity, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { GeneratedCover } from '@/components/generated-cover'
import {
  agentHue,
  formatRelative,
  plural,
  resolveStoredLabel,
  rhythmLabel,
  typeLabel,
} from '@/components/agents/agent-format'

interface AgentCardData {
  id: string
  name: string
  description?: string | null
  type?: string | null
  isEnabled: boolean
  frequency: string
  scheduledTime?: string | null
  scheduledDay?: number | null
  lastRun: string | Date | null
  nextRun?: string | Date | null
  _count: { actions: number }
  /** Most recent first. */
  actions: { id: string; status: string; createdAt: string | Date }[]
  notebook?: { id: string; name: string; color?: string | null } | null
  pendingProposals?: number
}

interface AgentCardProps {
  agent: AgentCardData
  onEdit: (id: string) => void
  onRefresh: () => void
  onToggle: (id: string, isEnabled: boolean) => void
  onOpenLogs: (id: string, name: string) => void
  /** Scrolls to the "To review" section. */
  onShowProposals?: () => void
  featured?: boolean
}

const BAR_SLOTS = 10

export function AgentCard({
  agent,
  onEdit,
  onRefresh,
  onToggle,
  onOpenLogs,
  onShowProposals,
  featured,
}: AgentCardProps) {
  const { t, language } = useLanguage()
  const [isRunning, setIsRunning] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isToggling, setIsToggling] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])

  const hue = agentHue(agent)
  const name = resolveStoredLabel(t, agent.name)
  const lastAction = agent.actions[0]

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(
    () => () => {
      if (pollRef.current) clearInterval(pollRef.current)
    },
    [],
  )

  const handleRun = async () => {
    setIsRunning(true)
    const toastId = toast.loading(t('agents.toasts.running'), {
      description: t('agents.toasts.runningDesc'),
      duration: Infinity,
    })
    try {
      const { runAgent } = await import('@/app/actions/agent-actions')
      const result = await runAgent(agent.id)
      if (!result.success) {
        toast.error(
          t('agents.toasts.runError', { error: result.error || t('agents.toasts.runFailed') }),
          { id: toastId },
        )
        setIsRunning(false)
        return
      }
      if (pollRef.current) clearInterval(pollRef.current)

      const startTime = Date.now()
      const MAX_POLL_TIME = 10 * 60 * 1000 // 10 minutes

      pollRef.current = setInterval(async () => {
        if (Date.now() - startTime > MAX_POLL_TIME) {
          if (pollRef.current) clearInterval(pollRef.current)
          pollRef.current = null
          setIsRunning(false)
          toast.error(t('agents.toasts.runError', { error: 'Timeout after 10 minutes' }), {
            id: toastId,
            description: '',
          })
          return
        }
        try {
          const res = await fetch(`/api/agents/run-for-note?agentId=${agent.id}`)
          if (!res.ok) throw new Error('Poll failed')
          const data = await res.json()
          if (data.status === 'success') {
            if (pollRef.current) clearInterval(pollRef.current)
            pollRef.current = null
            setIsRunning(false)
            toast.success(t('agents.toasts.runSuccess', { name: agent.name }), {
              id: toastId,
              duration: 6000,
              description: '',
            })
            onRefresh()
          } else if (data.status === 'failure') {
            if (pollRef.current) clearInterval(pollRef.current)
            pollRef.current = null
            setIsRunning(false)
            toast.error(
              t('agents.toasts.runError', {
                error: data.errorKey
                  ? t(data.errorKey)
                  : data.error || t('agents.toasts.runFailed'),
              }),
              { id: toastId, description: '' },
            )
            onRefresh()
          }
        } catch (err) {
          console.error('Polling error:', err)
        }
      }, 3000)
    } catch {
      toast.error(t('agents.toasts.runGenericError'), { id: toastId })
      setIsRunning(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm(t('agents.actions.deleteConfirm', { name: agent.name }))) return
    setIsDeleting(true)
    try {
      const { deleteAgent } = await import('@/app/actions/agent-actions')
      await deleteAgent(agent.id)
      toast.success(t('agents.toasts.deleted', { name: agent.name }))
    } catch {
      toast.error(t('agents.toasts.deleteError'))
    } finally {
      setIsDeleting(false)
      onRefresh()
    }
  }

  const handleToggle = async () => {
    const newEnabled = !agent.isEnabled
    setIsToggling(true)
    onToggle(agent.id, newEnabled)
    try {
      const { toggleAgent } = await import('@/app/actions/agent-actions')
      await toggleAgent(agent.id, newEnabled)
      toast.success(newEnabled ? t('agents.actions.toggleOn') : t('agents.actions.toggleOff'))
      onRefresh()
    } catch {
      onToggle(agent.id, !newEnabled)
      toast.error(t('agents.toasts.toggleError'))
    } finally {
      setIsToggling(false)
    }
  }

  // "Monitoring · Every day, 03:00 → Readings"
  const meta = [
    !agent.isEnabled ? t('appViews.agents.paused') : null,
    typeLabel(t, agent.type),
    rhythmLabel(t, language, agent),
  ]
    .filter(Boolean)
    .join(' · ')

  // Last result, in one sentence (relative times only once mounted: server and client clocks differ).
  const lastSentence = (() => {
    const since = (d: string | Date) => (mounted ? formatRelative(d, language) : '')
    const next =
      agent.isEnabled &&
      agent.frequency !== 'manual' &&
      agent.nextRun &&
      mounted &&
      new Date(agent.nextRun) > new Date()
        ? t('appViews.agents.lastNext', { when: formatRelative(agent.nextRun, language) })
        : null
    if (!lastAction) {
      if (next) return t('appViews.agents.lastNever') + ' ' + next
      return agent.frequency === 'manual'
        ? t('appViews.agents.lastManual')
        : t('appViews.agents.lastNever')
    }
    let sentence: string
    switch (lastAction.status) {
      case 'success':
        sentence = t('appViews.agents.lastSuccess', { when: since(lastAction.createdAt) })
        break
      case 'failure':
        sentence = t('appViews.agents.lastFailure', { when: since(lastAction.createdAt) })
        break
      case 'running':
        sentence = t('appViews.agents.lastRunning')
        break
      default:
        sentence = t('appViews.agents.lastPending')
    }
    return next ? `${sentence} ${next}` : sentence
  })()

  const runs = agent.actions.slice(0, BAR_SLOTS).reverse()
  const successCount = runs.filter((r) => r.status === 'success').length
  const lastSuccessIdx = runs.map((r) => r.status).lastIndexOf('success')
  const pending = agent.pendingProposals ?? 0

  const iconBtn =
    'inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none'

  return (
    <li
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-[16px] border border-border bg-card transition-shadow duration-150 ease-out hover:shadow-warm focus-within:shadow-warm motion-reduce:transition-none',
        featured && 'shadow-warm',
      )}
    >
      <div
        className={cn(
          'h-[110px] shrink-0 transition-opacity duration-150',
          !agent.isEnabled && 'opacity-55 saturate-[0.6]',
        )}
      >
        <GeneratedCover seed={agent.id} hue={hue} />
      </div>

      <div className="flex flex-1 flex-col gap-2.5 px-[18px] pb-4 pt-4">
        <div className="flex items-start gap-3">
          <h3 className="min-w-0 flex-1 font-serif text-[23px] font-normal leading-[1.15] tracking-[-0.01em] text-foreground">
            <button
              type="button"
              onClick={() => onEdit(agent.id)}
              className="text-start outline-none after:absolute after:inset-0 after:rounded-[16px] focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {name}
            </button>
          </h3>
          <Switch
            checked={agent.isEnabled}
            onCheckedChange={handleToggle}
            disabled={isToggling}
            className="relative z-10 mt-1.5"
            aria-label={t('appViews.agents.enabledLabel')}
            title={agent.isEnabled ? t('agents.actions.toggleOff') : t('agents.actions.toggleOn')}
          />
        </div>

        <p className="font-mono text-xs leading-relaxed text-muted-foreground">
          {meta}
          {agent.notebook && (
            <>
              {' '}
              <span aria-hidden className="inline-block rtl:-scale-x-100">
                →
              </span>{' '}
              <span className="sr-only">{t('agents.form.targetNotebook')} </span>
              {agent.notebook.name}
            </>
          )}
        </p>

        <p
          className={cn(
            'text-sm leading-[1.55]',
            lastAction?.status === 'failure'
              ? 'text-destructive'
              : agent.isEnabled
                ? 'text-body-ink'
                : 'text-muted-foreground',
          )}
        >
          {lastSentence}
        </p>

        {runs.length >= 2 && (
          <div
            role="img"
            aria-label={t('appViews.agents.runsBarsLabel', {
              success: successCount,
              count: runs.length,
            })}
            className="flex h-[22px] items-end gap-[3px]"
          >
            {runs.map((run, i) => (
              <span
                key={run.id}
                className={cn(
                  'w-2.5 rounded-[2px]',
                  run.status === 'success'
                    ? 'h-full'
                    : run.status === 'failure'
                      ? 'h-[45%] bg-destructive'
                      : 'h-[65%] bg-faint-foreground',
                )}
                style={
                  run.status === 'success'
                    ? { background: i === lastSuccessIdx ? hue.solid : hue.mid }
                    : undefined
                }
              />
            ))}
          </div>
        )}

        <div className="mt-auto flex min-h-8 items-center gap-2 pt-1">
          {pending > 0 && onShowProposals ? (
            <button
              type="button"
              onClick={onShowProposals}
              className="relative z-10 inline-flex h-7 items-center gap-1.5 rounded-full bg-ai-soft px-2.5 text-xs font-medium text-ai transition-colors duration-150 hover:bg-ai-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Sparkles className="size-3" aria-hidden />
              {plural(t, language, 'appViews.agents.toValidateCount', pending)}
            </button>
          ) : !agent.isEnabled ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToggle}
              disabled={isToggling}
              className="relative z-10 rounded-full px-3"
            >
              {t('appViews.agents.resume')}
            </Button>
          ) : null}

          <div className="relative z-10 ms-auto flex items-center gap-0.5 transition-opacity duration-150 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 motion-reduce:transition-none">
            <button
              type="button"
              onClick={handleRun}
              disabled={isRunning || !agent.isEnabled}
              className={iconBtn}
              aria-label={t('agents.actions.run')}
              title={t('agents.actions.run')}
            >
              {isRunning ? (
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <Play className="size-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onOpenLogs(agent.id, name)}
              className={iconBtn}
              aria-label={t('agents.runLog.title')}
              title={t('agents.runLog.title')}
            >
              <Activity className="size-4" />
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={isDeleting}
              className={cn(iconBtn, 'hover:text-destructive')}
              aria-label={t('agents.actions.delete')}
              title={t('agents.actions.delete')}
            >
              {isDeleting ? (
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <Trash2 className="size-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </li>
  )
}
