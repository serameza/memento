'use client'

import { useState, useEffect } from 'react'
import { X, Loader2, ChevronDown, Wrench, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatMoment, formatRelative } from '@/components/agents/agent-format'

interface AgentRunLogProps {
  agentId: string
  agentName: string
  onClose: () => void
}

interface Action {
  id: string
  status: string
  result?: string | null
  log?: string | null
  input?: string | null
  toolLog?: string | null
  tokensUsed?: number | null
  createdAt: string | Date
}

interface ToolLogStep {
  step: number
  text?: string
  toolCalls?: Array<{ toolName: string; args: any }>
  toolResults?: Array<{ toolName: string; preview?: string }>
}

const statusKeys: Record<string, string> = {
  success: 'agents.status.success',
  failure: 'agents.status.failure',
  running: 'agents.status.running',
  pending: 'agents.status.pending',
}

export function AgentRunLog({ agentId, agentName, onClose }: AgentRunLogProps) {
  const { t, language } = useLanguage()
  const [actions, setActions] = useState<Action[]>([])
  const [loading, setLoading] = useState(true)
  const [isDeleting, setIsDeleting] = useState(false)

  const loadActions = async () => {
    setLoading(true)
    try {
      const { getAgentActions } = await import('@/app/actions/agent-actions')
      const data = await getAgentActions(agentId)
      setActions(data)
    } catch {
      // the log stays empty
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadActions()
  }, [agentId])

  const handleClearHistory = async () => {
    if (!confirm(t('agents.runLog.clearConfirm'))) return
    setIsDeleting(true)
    try {
      const { deleteAgentHistory } = await import('@/app/actions/agent-actions')
      await deleteAgentHistory(agentId)
      setActions([])
      toast.success(t('agents.runLog.cleared'))
    } catch {
      toast.error(t('agents.toasts.deleteError'))
    } finally {
      setIsDeleting(false)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30 dark:bg-black/55"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-run-log-title"
        className="flex h-full w-full max-w-md flex-col overflow-hidden border-s border-border bg-popover text-popover-foreground animate-in slide-in-from-right duration-200 rtl:slide-in-from-left motion-reduce:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="agent-run-log-title"
              className="truncate font-serif text-[22px] leading-tight text-foreground"
            >
              {agentName}
            </h2>
            <p className="text-xs text-muted-foreground">{t('agents.runLog.title')}</p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {actions.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={handleClearHistory}
                disabled={isDeleting}
                className="text-muted-foreground hover:text-destructive"
                aria-label={t('agents.runLog.clearHistory')}
                title={t('agents.runLog.clearHistory')}
              >
                {isDeleting ? (
                  <Loader2 className="animate-spin motion-reduce:animate-none" />
                ) : (
                  <Trash2 />
                )}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              className="text-muted-foreground"
              aria-label={t('common.close')}
              title={t('common.close')}
              autoFocus
            >
              <X />
            </Button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-5">
          {loading && (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="size-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
            </div>
          )}

          {!loading && actions.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {t('agents.runLog.noHistory')}
            </p>
          )}

          {actions.length > 0 && (
            <ol className="ms-[5px] flex flex-col gap-5 border-s border-foreground/[0.13] py-5 ps-[18px]">
              {actions.map((action) => {
                let toolSteps: ToolLogStep[] = []
                try {
                  toolSteps = action.toolLog ? JSON.parse(action.toolLog) : []
                } catch {
                  // an unreadable log just shows no tool steps
                }
                const dot =
                  action.status === 'success'
                    ? 'bg-ai'
                    : action.status === 'failure'
                      ? 'bg-destructive'
                      : 'bg-faint-foreground'

                return (
                  <li key={action.id} className="relative">
                    <span
                      aria-hidden
                      className={cn(
                        'absolute -start-[24.5px] top-[5px] size-[11px] rounded-full border-2 border-popover',
                        dot,
                        action.status === 'running' && 'animate-pulse motion-reduce:animate-none',
                      )}
                    />
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span
                        className="font-mono text-xs text-muted-foreground"
                        title={formatRelative(action.createdAt, language)}
                      >
                        {formatMoment(action.createdAt, language)}
                      </span>
                      <span
                        className={cn(
                          'text-xs font-medium',
                          action.status === 'failure'
                            ? 'text-destructive'
                            : action.status === 'success'
                              ? 'text-ai'
                              : 'text-muted-foreground',
                        )}
                      >
                        {t(statusKeys[action.status] || action.status)}
                      </span>
                    </div>
                    {action.log && (
                      <p className="mt-0.5 line-clamp-3 break-words text-[13px] leading-relaxed text-body-ink">
                        {action.log}
                      </p>
                    )}

                    {toolSteps.length > 0 && (
                      <details className="group mt-2">
                        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-sm text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                          <Wrench className="size-3" aria-hidden />
                          {t('agents.runLog.toolTrace', { count: toolSteps.length })}
                          <ChevronDown
                            className="size-3 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
                            aria-hidden
                          />
                        </summary>
                        <div className="mt-2 space-y-2">
                          {toolSteps.map((step, i) => (
                            <div key={i} className="border-s border-border ps-3 text-xs">
                              <span className="text-muted-foreground">
                                {t('agents.runLog.step', { num: step.step })}
                              </span>
                              {step.toolCalls && step.toolCalls.length > 0 && (
                                <div className="mt-1 space-y-1">
                                  {step.toolCalls.map((tc, j) => (
                                    <div key={j} className="truncate rounded-md bg-muted px-2 py-1">
                                      <span className="font-mono text-foreground">
                                        {tc.toolName}
                                      </span>
                                      <span className="ms-1.5 font-mono text-muted-foreground">
                                        {JSON.stringify(tc.args ?? {}).substring(0, 80)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </aside>
    </div>
  )
}
