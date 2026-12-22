'use client'

import { useState, useCallback, useMemo, useEffect, useRef } from 'react'

import { Plus, Bot, Search, LifeBuoy } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ViewEmpty, viewTabClass } from '@/components/view-header'

import { AgentCard } from '@/components/agents/agent-card'
import { AgentDetailView } from '@/components/agents/agent-detail-view'
import { AgentTemplates } from '@/components/agents/agent-templates'
import { AgentRunLog } from '@/components/agents/agent-run-log'
import { AgentHelp } from '@/components/agents/agent-help'
import { AgentProposals } from '@/components/agents/agent-proposals'
import { AgentJournal } from '@/components/agents/agent-journal'
import { AgentSuggestions } from '@/components/agents/agent-suggestions'
import {
  formatRelative,
  plural,
  resolveStoredLabel,
  useMounted,
} from '@/components/agents/agent-format'
import { createAgent, updateAgent } from '@/app/actions/agent-actions'
import { getAgentsOverview, type AgentsOverview, type OverviewAgent } from './actions'
import { VIEW_FRAME_CLASS, VIEW_TOP_CLASS } from '@/components/view-header'

interface Notebook {
  id: string
  name: string
  icon?: string | null
  color?: string | null
  parentId?: string | null
}

interface AgentsPageClientProps {
  overview: AgentsOverview
  notebooks: Notebook[]
}

/** The search field appears from this many agents on. */
const SEARCH_FROM = 7

/** Tabs group agent types into the template categories (short, already translated labels). */
type Category = 'veille' | 'digest' | 'tools' | 'generate'
const CATEGORY_ORDER: Category[] = ['veille', 'digest', 'tools', 'generate']
const CATEGORY_LABEL: Record<Category, string> = {
  veille: 'agents.templates.categoryWatch',
  digest: 'agents.templates.categoryDigest',
  tools: 'agents.templates.categoryTools',
  generate: 'agents.templates.categoryGenerate',
}
const categoryOf = (type: string | null | undefined): Category => {
  switch (type || 'scraper') {
    case 'scraper':
    case 'monitor':
      return 'veille'
    case 'morning-briefing':
      return 'digest'
    case 'slide-generator':
    case 'excalidraw-generator':
      return 'generate'
    default:
      return 'tools'
  }
}

export function AgentsPageClient({ overview: initialOverview, notebooks }: AgentsPageClientProps) {
  const { t, language } = useLanguage()
  const mounted = useMounted()
  const [overview, setOverview] = useState(initialOverview)
  const agents = overview.agents
  const [selectedAgent, setSelectedAgent] = useState<OverviewAgent | null>(null)
  const [isNewAgent, setIsNewAgent] = useState(false)
  const [logAgent, setLogAgent] = useState<{ id: string; name: string } | null>(null)
  const [showHelp, setShowHelp] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('')

  const refresh = useCallback(async () => {
    try {
      const updated = await getAgentsOverview()
      setOverview(updated)
      return updated.agents
    } catch {
      return null
    }
  }, [])

  // Toasts for runs that finished on their own (schedule) while the page is open.
  const prevActionsRef = useRef<Record<string, string | null>>({})
  const checkForNewActions = useCallback(
    (updated: OverviewAgent[]) => {
      for (const agent of updated) {
        const lastAction = agent.actions[0]
        if (!lastAction) continue
        const prevId = prevActionsRef.current[agent.id]
        if (prevId === undefined) continue
        if (prevId !== lastAction.id) {
          const age = Date.now() - new Date(lastAction.createdAt).getTime()
          if (age < 5 * 60 * 1000) {
            if (lastAction.status === 'success') {
              toast.success(t('agents.toasts.autoRunSuccess', { name: agent.name }))
            } else if (lastAction.status === 'failure') {
              toast.error(t('agents.toasts.autoRunError', { name: agent.name }))
            }
          }
        }
        prevActionsRef.current[agent.id] = lastAction.id
      }
    },
    [t],
  )

  useEffect(() => {
    for (const agent of initialOverview.agents) {
      prevActionsRef.current[agent.id] = agent.actions[0]?.id ?? null
    }
    const interval = setInterval(async () => {
      const updated = await refresh()
      if (updated) checkForNewActions(updated)
    }, 30000)
    const onVisible = async () => {
      if (document.visibilityState === 'visible') {
        const updated = await refresh()
        if (updated) checkForNewActions(updated)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh, checkForNewActions, initialOverview.agents])

  const handleToggle = useCallback((id: string, isEnabled: boolean) => {
    setOverview((prev) => ({
      ...prev,
      agents: prev.agents.map((a) => (a.id === id ? { ...a, isEnabled } : a)),
    }))
  }, [])

  const handleCreate = useCallback(() => {
    setIsNewAgent(true)
    setSelectedAgent(null)
  }, [])

  const handleEdit = useCallback(
    (id: string) => {
      const agent = agents.find((a) => a.id === id)
      if (agent) {
        setIsNewAgent(false)
        setSelectedAgent(agent)
      }
    },
    [agents],
  )

  const handleSave = useCallback(
    async (formData: FormData) => {
      const data = {
        name: formData.get('name') as string,
        description: (formData.get('description') as string) || undefined,
        type: formData.get('type') as string,
        role: formData.get('role') as string,
        sourceUrls: formData.get('sourceUrls')
          ? JSON.parse(formData.get('sourceUrls') as string)
          : undefined,
        sourceNotebookId: (formData.get('sourceNotebookId') as string) || undefined,
        sourceNoteIds: formData.get('sourceNoteIds')
          ? JSON.parse(formData.get('sourceNoteIds') as string)
          : undefined,
        targetNotebookId: (formData.get('targetNotebookId') as string) || undefined,
        frequency: formData.get('frequency') as string,
        tools: formData.get('tools') ? JSON.parse(formData.get('tools') as string) : undefined,
        maxSteps: formData.get('maxSteps') ? Number(formData.get('maxSteps')) : undefined,
        notifyEmail: formData.get('notifyEmail') === 'true',
        includeImages: formData.get('includeImages') === 'true',
        scheduledTime: (formData.get('scheduledTime') as string) || undefined,
        scheduledDay: formData.get('scheduledDay')
          ? Number(formData.get('scheduledDay'))
          : undefined,
        timezone: (formData.get('timezone') as string) || undefined,
        slideTheme: (formData.get('slideTheme') as string) || undefined,
        slideStyle: (formData.get('slideStyle') as string) || undefined,
      }
      if (selectedAgent && !isNewAgent) {
        await updateAgent(selectedAgent.id, data)
        toast.success(t('agents.toasts.updated'))
      } else {
        await createAgent(data)
        toast.success(t('agents.toasts.created'))
      }
      setSelectedAgent(null)
      setIsNewAgent(false)
      await refresh()
    },
    [selectedAgent, isNewAgent, refresh, t],
  )

  const handleBack = useCallback(() => {
    setSelectedAgent(null)
    setIsNewAgent(false)
    void refresh()
  }, [refresh])

  const scrollToProposals = useCallback(() => {
    document.getElementById('agents-proposals')?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    })
  }, [])

  // Tabs: only the categories the user actually has.
  const typeTabs = useMemo(() => {
    const present = new Set(agents.map((a) => categoryOf(a.type)))
    return CATEGORY_ORDER.filter((c) => present.has(c))
  }, [agents])
  const activeFilter = typeFilter && typeTabs.includes(typeFilter as Category) ? typeFilter : ''

  const filteredAgents = useMemo(() => {
    return agents.filter((agent) => {
      const matchesType = !activeFilter || categoryOf(agent.type) === activeFilter
      if (!searchQuery.trim()) return matchesType
      const q = searchQuery.toLowerCase()
      const name = resolveStoredLabel(t, agent.name).toLowerCase()
      const matchesSearch = name.includes(q) || (agent.description ?? '').toLowerCase().includes(q)
      return matchesType && matchesSearch
    })
  }, [agents, searchQuery, activeFilter, t])

  const existingAgentNames = useMemo(() => agents.map((a) => a.name), [agents])

  // The header sentence, composed from what is already loaded (no AI).
  const intro = useMemo(() => {
    if (agents.length === 0) return t('appViews.agents.introEmpty')
    const parts: string[] = []
    const active = agents.filter((a) => a.isEnabled).length
    parts.push(
      active === 0
        ? t('appViews.agents.introAllPaused')
        : plural(t, language, 'appViews.agents.introActive', active),
    )
    const last = overview.journal[0]
    if (last && mounted) {
      const name = resolveStoredLabel(t, last.agent.name)
      const when = formatRelative(last.createdAt, language)
      if (last.status === 'success')
        parts.push(t('appViews.agents.introLastSuccess', { name, when }))
      else if (last.status === 'failure')
        parts.push(t('appViews.agents.introLastFailure', { name, when }))
      else parts.push(t('appViews.agents.journalRunning', { name }))
    }
    const pending = overview.proposals.length
    if (pending > 0) {
      parts.push(plural(t, language, 'appViews.agents.introPending', pending))
    } else if (mounted) {
      const now = Date.now()
      const next = agents
        .filter(
          (a) =>
            a.isEnabled &&
            a.frequency !== 'manual' &&
            a.nextRun &&
            new Date(a.nextRun).getTime() > now,
        )
        .sort((a, b) => new Date(a.nextRun!).getTime() - new Date(b.nextRun!).getTime())[0]
      if (next) {
        parts.push(
          t('appViews.agents.introNext', {
            name: resolveStoredLabel(t, next.name),
            when: formatRelative(next.nextRun!, language),
          }),
        )
      }
    }
    return parts.join(language === 'zh' || language === 'ja' ? '' : ' ')
  }, [agents, overview.journal, overview.proposals.length, mounted, t, language])

  const showDetail = selectedAgent !== null || isNewAgent
  const hasJournal = overview.journal.length > 0

  return (
    <>
      {showDetail ? (
        <AgentDetailView
          agent={isNewAgent ? null : selectedAgent}
          notebooks={notebooks}
          onSave={handleSave}
          onBack={handleBack}
          onOpenLogs={(id, name) => setLogAgent({ id, name })}
          onOpenHelp={() => setShowHelp(true)}
          isNew={isNewAgent}
        />
      ) : (
        <div className={cn(VIEW_FRAME_CLASS, VIEW_TOP_CLASS, 'pb-24')}>
          <div className="flex flex-col gap-10 sm:gap-11">
            {/* Header */}
            <header className="flex flex-wrap items-end gap-x-6 gap-y-5">
              <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-3.5">
                <h1 className="font-serif text-[44px] font-normal leading-[1.02] tracking-[-0.025em] text-foreground sm:text-[56px]">
                  {t('nav.agents')}
                </h1>
                <p className="max-w-[700px] font-serif text-[19px] leading-[1.45] text-body-ink sm:text-[21px]">
                  {intro}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="ghost"
                  onClick={() => setShowHelp(true)}
                  title={t('agents.help.title')}
                  className="h-9 rounded-full px-3 font-normal text-muted-foreground"
                >
                  <LifeBuoy className="size-3.5" aria-hidden />
                  {t('agents.help.btnLabel')}
                </Button>
                <AgentSuggestions
                  suggestions={overview.suggestions}
                  onChanged={() => void refresh()}
                />
                <Button variant="ink" onClick={handleCreate} className="h-9 px-4">
                  <Plus className="size-3.5" />
                  {t('agents.newAgent')}
                </Button>
              </div>
            </header>

            <AgentProposals
              id="agents-proposals"
              proposals={overview.proposals}
              onChanged={() => void refresh()}
            />

            {/* My agents */}
            <section aria-labelledby="agents-mine" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border">
                <h2 id="agents-mine" className="py-2 text-[15px] font-semibold text-foreground">
                  {t('agents.myAgents')}
                </h2>
                <span className="flex-1" />
                {typeTabs.length > 1 && (
                  <div
                    role="tablist"
                    aria-label={t('agents.form.agentType')}
                    className="-mb-px flex max-w-full items-center gap-5 overflow-x-auto [scrollbar-width:none]"
                  >
                    {['', ...typeTabs].map((value) => (
                      <button
                        key={value || 'all'}
                        type="button"
                        role="tab"
                        aria-selected={activeFilter === value}
                        onClick={() => setTypeFilter(value)}
                        className={viewTabClass(activeFilter === value)}
                      >
                        {value ? t(CATEGORY_LABEL[value as Category]) : t('agents.filterAll')}
                      </button>
                    ))}
                  </div>
                )}
                {agents.length >= SEARCH_FROM && (
                  <div className="relative mb-1.5 w-full sm:w-52">
                    <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint-foreground" />
                    <Input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('agents.searchPlaceholder')}
                      aria-label={t('agents.searchPlaceholder')}
                      className="h-7 border-transparent bg-muted ps-8 text-[13px] focus-visible:bg-background"
                    />
                  </div>
                )}
              </div>

              {agents.length === 0 ? (
                <ViewEmpty
                  icon={<Bot />}
                  title={t('agents.noAgents')}
                  description={t('agents.noAgentsDescription')}
                  className="py-10"
                />
              ) : filteredAgents.length > 0 ? (
                <ul className="grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-3">
                  {filteredAgents.map((agent, i) => (
                    <AgentCard
                      key={agent.id}
                      agent={agent}
                      featured={i === 0 && overview.proposals.length === 0}
                      onEdit={handleEdit}
                      onRefresh={() => void refresh()}
                      onToggle={handleToggle}
                      onOpenLogs={(id, name) => setLogAgent({ id, name })}
                      onShowProposals={scrollToProposals}
                    />
                  ))}
                </ul>
              ) : (
                <ViewEmpty icon={<Search />} title={t('agents.noResults')} className="py-10" />
              )}
            </section>

            {/* Journal + templates */}
            <div className={cn('grid gap-12', hasJournal && 'lg:grid-cols-2')}>
              {hasJournal && (
                <AgentJournal
                  entries={overview.journal}
                  onOpenLogs={(id, name) => setLogAgent({ id, name })}
                />
              )}
              <section
                aria-labelledby="agent-templates-title"
                className="flex min-w-0 flex-col gap-3.5"
              >
                <h2
                  id="agent-templates-title"
                  className="text-[15px] font-semibold text-foreground"
                >
                  {t('appViews.agents.templatesTitle')}
                </h2>
                <AgentTemplates
                  onInstalled={() => void refresh()}
                  existingAgentNames={existingAgentNames}
                  wide={!hasJournal}
                />
              </section>
            </div>
          </div>
        </div>
      )}

      {logAgent && (
        <AgentRunLog
          agentId={logAgent.id}
          agentName={logAgent.name}
          onClose={() => setLogAgent(null)}
        />
      )}
      <AgentHelp open={showHelp} onClose={() => setShowHelp(false)} />
    </>
  )
}
