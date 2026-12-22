'use client'

import React, { useState, useMemo, useRef, useEffect } from 'react'
import { motion } from 'motion/react'
import {
  ArrowLeft,
  Plus,
  Trash2,
  Globe,
  FileSearch,
  FilePlus,
  FileText,
  ExternalLink,
  Brain,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Presentation,
  Pencil,
  Check,
  Eye,
  Search,
  Settings,
  Activity,
  Loader2,
  LifeBuoy,
  ListChecks,
} from 'lucide-react'
import { HierarchicalNotebookSelector } from '@/components/hierarchical-notebook-selector'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { usePlural } from '@/lib/i18n/use-plural'
import { SLIDE_THEMES, resolveSlideTheme } from '@/lib/slides/themes'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { segmentedTrackClass, segmentClass } from '@/components/view-header'
import { GeneratedCover } from '@/components/generated-cover'
import { getNotebookHue } from '@/lib/theme/notebook-colors'
import { rhythmLabel, typeLabel } from '@/components/agents/agent-format'

type AgentType =
  | 'scraper'
  | 'researcher'
  | 'monitor'
  | 'custom'
  | 'slide-generator'
  | 'excalidraw-generator'
  | 'task-extractor'
  | 'morning-briefing'
  | 'inbox-triage'

function FieldHelp({ tooltip }: { tooltip: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={tooltip}
          className="ms-1.5 inline-flex items-center rounded-sm text-faint-foreground transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <HelpCircle className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs text-balance">
        {tooltip}
      </TooltipContent>
    </Tooltip>
  )
}

const TOOL_PRESETS: Record<string, string[]> = {
  scraper: [],
  researcher: ['web_search', 'web_scrape', 'note_search', 'note_create', 'memory_search'],
  monitor: ['note_search', 'note_read', 'note_create', 'memory_search'],
  custom: ['memory_search'],
  'slide-generator': [],
  'excalidraw-generator': [],
  'task-extractor': ['note_search', 'note_read', 'task_extract', 'note_create'],
  'morning-briefing': [],
  'inbox-triage': [],
}

interface AgentDetailViewProps {
  agent?: {
    id: string
    name: string
    description?: string | null
    type?: string | null
    role: string
    sourceUrls?: string | null
    sourceNotebookId?: string | null
    sourceNoteIds?: string | null
    targetNotebookId?: string | null
    frequency: string
    isEnabled: boolean
    tools?: string | null
    maxSteps?: number
    notifyEmail?: boolean
    includeImages?: boolean
    scheduledTime?: string | null
    scheduledDay?: number | null
    timezone?: string | null
    slideTheme?: string | null
    slideStyle?: string | null
    lastRun: string | Date | null
    nextRun?: string | Date | null
    createdAt: string | Date
    _count: { actions: number }
    actions: { id: string; status: string; createdAt: string | Date }[]
  } | null
  notebooks: {
    id: string
    name: string
    icon?: string | null
    color?: string | null
    parentId?: string | null
  }[]
  onSave: (data: FormData) => Promise<void>
  onBack: () => void
  onOpenLogs: (agentId: string, agentName: string) => void
  onOpenHelp: () => void
  isNew?: boolean
}

export function AgentDetailView({
  agent,
  notebooks,
  onSave,
  onBack,
  onOpenLogs,
  onOpenHelp,
  isNew,
}: AgentDetailViewProps) {
  const { t, language } = useLanguage()
  const tp = usePlural()
  const [name, setName] = useState(agent?.name || '')
  const [description, setDescription] = useState(agent?.description || '')
  const [type, setType] = useState<AgentType>((agent?.type as AgentType) || 'scraper')
  const [role, setRole] = useState(agent?.role || '')
  const [urls, setUrls] = useState<string[]>(() => {
    if (agent?.sourceUrls) {
      try {
        return JSON.parse(agent.sourceUrls)
      } catch {
        return ['']
      }
    }
    return ['']
  })
  const [sourceNotebookId, setSourceNotebookId] = useState(agent?.sourceNotebookId || '')
  const [sourceNoteIds, setSourceNoteIds] = useState<string[]>(() => {
    if (agent?.sourceNoteIds) {
      try {
        return JSON.parse(agent.sourceNoteIds)
      } catch {
        return []
      }
    }
    return []
  })
  const [noteOptions, setNoteOptions] = useState<{ id: string; title: string }[]>([])
  const [targetNotebookId, setTargetNotebookId] = useState(agent?.targetNotebookId || '')
  const [frequency, setFrequency] = useState(agent?.frequency || 'manual')
  const [scheduledTime, setScheduledTime] = useState(agent?.scheduledTime || '08:00')
  const [scheduledDay, setScheduledDay] = useState<number>(agent?.scheduledDay ?? 1)
  const [timezone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone
    } catch {
      return 'UTC'
    }
  })
  const [selectedTools, setSelectedTools] = useState<string[]>(() => {
    if (agent?.tools) {
      try {
        const parsed = JSON.parse(agent.tools)
        if (parsed.length > 0) return parsed
      } catch {
        // unreadable tool list: use the preset of the agent type
      }
    }
    return TOOL_PRESETS[(agent?.type as AgentType) || 'scraper'] || []
  })
  const [maxSteps, setMaxSteps] = useState(agent?.maxSteps || 10)
  const [notifyEmail, setNotifyEmail] = useState(agent?.notifyEmail)
  const [includeImages, setIncludeImages] = useState(agent?.includeImages)
  const [slideTheme, setSlideTheme] = useState(agent?.slideTheme || '')
  const [slideStyle] = useState<'soft' | 'sharp' | 'rounded' | 'pill'>(
    (agent?.slideStyle as 'soft' | 'sharp' | 'rounded' | 'pill') || 'soft',
  )
  const [excalidrawStyle, setExcalidrawStyle] = useState<'default' | 'austere' | 'sketch-plus'>(
    () => {
      if (agent?.slideStyle === 'austere') return 'austere'
      if (agent?.slideStyle === 'sketch-plus') return 'sketch-plus'
      return 'default'
    },
  )
  const [excalidrawType, setExcalidrawType] = useState<
    | 'auto'
    | 'architecture-cloud'
    | 'flowchart'
    | 'mindmap'
    | 'org-chart'
    | 'timeline'
    | 'process-map'
  >(() => {
    const value = (agent?.slideTheme || '').trim()
    if (
      value === 'auto' ||
      value === 'architecture-cloud' ||
      value === 'mindmap' ||
      value === 'org-chart' ||
      value === 'timeline' ||
      value === 'process-map'
    )
      return value
    return 'flowchart'
  })
  const [isSaving, setIsSaving] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(() => {
    if (agent?.tools) {
      try {
        const tools = JSON.parse(agent.tools)
        if (tools.length > 0) return true
      } catch {
        // unreadable tool list: keep the advanced section closed
      }
    }
    if (agent?.role && agent.role.trim().length > 0) return true
    return false
  })

  useEffect(() => {
    if (
      !sourceNotebookId ||
      (type !== 'slide-generator' && type !== 'excalidraw-generator' && type !== 'monitor')
    ) {
      setNoteOptions([])
      return
    }
    fetch(`/api/notes?notebookId=${sourceNotebookId}&limit=50`)
      .then((r) => r.json())
      .then((data) => {
        const notes = Array.isArray(data.data) ? data.data : Array.isArray(data) ? data : []
        setNoteOptions(notes.map((n: any) => ({ id: n.id, title: n.title || 'Sans titre' })))
      })
      .catch(() => setNoteOptions([]))
  }, [sourceNotebookId, type])

  const availableTools = useMemo(
    () => [
      { id: 'web_search', icon: Globe, labelKey: 'agents.tools.webSearch' },
      { id: 'web_scrape', icon: ExternalLink, labelKey: 'agents.tools.webScrape' },
      { id: 'note_search', icon: FileSearch, labelKey: 'agents.tools.noteSearch' },
      { id: 'note_read', icon: FileText, labelKey: 'agents.tools.noteRead' },
      { id: 'note_create', icon: FilePlus, labelKey: 'agents.tools.noteCreate' },
      { id: 'memory_search', icon: Brain, labelKey: 'agents.tools.memorySearch' },
      { id: 'generate_pptx', icon: Presentation, labelKey: 'agents.tools.generatePptx' },
      { id: 'generate_slides', icon: Presentation, labelKey: 'agents.tools.generateSlides' },
      { id: 'generate_excalidraw', icon: Pencil, labelKey: 'agents.tools.generateExcalidraw' },
    ],
    [],
  )

  const prevTypeRef = useRef(type)
  if (prevTypeRef.current !== type) {
    prevTypeRef.current = type
    setSelectedTools(TOOL_PRESETS[type] || [])
    setRole('')
  }

  const addUrl = () => setUrls([...urls, ''])
  const removeUrl = (index: number) => setUrls(urls.filter((_, i) => i !== index))
  const updateUrl = (index: number, value: string) => {
    const newUrls = [...urls]
    newUrls[index] = value
    setUrls(newUrls)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      toast.error(t('agents.form.nameRequired'))
      return
    }
    setIsSaving(true)
    try {
      const formData = new FormData()
      formData.set('name', name.trim())
      formData.set('description', description.trim())
      formData.set('type', type)
      formData.set('role', role || t(`agents.defaultRoles.${type}`))
      formData.set('frequency', frequency)
      formData.set('targetNotebookId', targetNotebookId)
      if (type === 'monitor' || type === 'slide-generator' || type === 'excalidraw-generator') {
        formData.set('sourceNotebookId', sourceNotebookId)
      }
      if (sourceNoteIds.length > 0) {
        formData.set('sourceNoteIds', JSON.stringify(sourceNoteIds))
      }
      const validUrls = urls.filter((u) => u.trim())
      if (validUrls.length > 0) {
        formData.set('sourceUrls', JSON.stringify(validUrls))
      }
      formData.set('tools', JSON.stringify(selectedTools))
      formData.set('maxSteps', String(maxSteps))
      formData.set('notifyEmail', String(notifyEmail))
      formData.set('includeImages', String(includeImages))
      formData.set('scheduledTime', scheduledTime)
      formData.set('scheduledDay', String(scheduledDay))
      formData.set('timezone', timezone)
      if (type === 'slide-generator') {
        if (slideTheme) formData.set('slideTheme', slideTheme)
        formData.set('slideStyle', slideStyle)
      }
      if (type === 'excalidraw-generator') {
        formData.set('slideTheme', excalidrawType)
        formData.set('slideStyle', excalidrawStyle)
      }
      await onSave(formData)
    } catch {
      toast.error(t('agents.toasts.saveError'))
    } finally {
      setIsSaving(false)
    }
  }

  const showSourceNotebook =
    type === 'monitor' || type === 'slide-generator' || type === 'excalidraw-generator'

  // Same hue as the agent's card: its target notebook's, otherwise derived from its id.
  const targetNotebook = notebooks.find((nb) => nb.id === targetNotebookId) ?? null
  const hue = targetNotebook
    ? getNotebookHue(targetNotebook)
    : getNotebookHue({ id: agent?.id ?? 'new-agent' })
  const lastAction = agent?.actions?.[0]
  const showTarget = targetNotebook && type !== 'slide-generator' && type !== 'excalidraw-generator'
  const metaLine = (
    <>
      {typeLabel(t, type)} · {rhythmLabel(t, language, { frequency, scheduledTime, scheduledDay })}
      {showTarget && (
        <>
          {' '}
          <span aria-hidden className="inline-block rtl:-scale-x-100">
            →
          </span>{' '}
          <span className="sr-only">{t('agents.form.targetNotebook')} </span>
          {targetNotebook.name}
        </>
      )}
    </>
  )

  const inputCls =
    'h-9 w-full rounded-[10px] border border-input bg-card px-2.5 text-sm text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-faint-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20'
  const selectCls = `${inputCls} cursor-pointer appearance-none pe-8`
  const choiceCls = (active: boolean) =>
    `inline-flex min-h-8 items-center gap-2 rounded-full border px-3 py-1.5 text-start text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none ${
      active
        ? 'border-foreground bg-foreground text-background'
        : 'border-border bg-card text-muted-foreground hover:text-foreground'
    }`

  const typeOptions = [
    {
      value: 'researcher' as AgentType,
      labelKey: 'agents.types.researcher',
      descKey: 'agents.typeDescriptions.researcher',
      icon: Search,
    },
    {
      value: 'scraper' as AgentType,
      labelKey: 'agents.types.scraper',
      descKey: 'agents.typeDescriptions.scraper',
      icon: Globe,
    },
    {
      value: 'monitor' as AgentType,
      labelKey: 'agents.types.monitor',
      descKey: 'agents.typeDescriptions.monitor',
      icon: Eye,
    },
    {
      value: 'custom' as AgentType,
      labelKey: 'agents.types.custom',
      descKey: 'agents.typeDescriptions.custom',
      icon: Settings,
    },
    {
      value: 'slide-generator' as AgentType,
      labelKey: 'agents.types.slideGenerator',
      descKey: 'agents.typeDescriptions.slideGenerator',
      icon: Presentation,
    },
    {
      value: 'excalidraw-generator' as AgentType,
      labelKey: 'agents.types.excalidrawGenerator',
      descKey: 'agents.typeDescriptions.excalidrawGenerator',
      icon: Pencil,
    },
    {
      value: 'task-extractor' as AgentType,
      labelKey: 'agents.types.taskExtractor',
      descKey: 'agents.typeDescriptions.taskExtractor',
      icon: ListChecks,
    },
  ]

  const handleDelete = async () => {
    if (!agent || !confirm(t('agents.actions.deleteConfirm', { name: agent.name }))) return
    try {
      const { deleteAgent } = await import('@/app/actions/agent-actions')
      await deleteAgent(agent.id)
      toast.success(t('agents.toasts.deleted', { name: agent.name }))
      onBack()
    } catch {
      toast.error(t('agents.toasts.deleteError'))
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      className="flex min-h-full flex-col"
    >
      <div className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 w-full max-w-[880px] items-center justify-between gap-2 px-5 sm:px-8">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="-ms-2 rounded-full text-muted-foreground"
          >
            <ArrowLeft className="rtl:-scale-x-100" />
            {t('agents.form.back')}
          </Button>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              onClick={onOpenHelp}
              className="h-9 rounded-full px-3 font-normal text-muted-foreground"
              title={t('agents.help.title')}
            >
              <LifeBuoy className="size-3.5" aria-hidden />
              <span className="max-sm:sr-only">{t('agents.help.btnLabel')}</span>
            </Button>
            {!isNew && agent && (
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenLogs(agent.id, agent.name)}
                className="h-9 rounded-full px-3.5"
              >
                <Activity className="size-3.5" />
                <span className="max-sm:sr-only">{t('agents.runLog.title')}</span>
              </Button>
            )}
            <Button
              form="agent-config-form"
              type="submit"
              variant="ink"
              disabled={isSaving}
              className="h-9 px-4"
            >
              {isSaving && <Loader2 className="animate-spin motion-reduce:animate-none" />}
              {isNew ? t('agents.form.create') : t('agents.form.save')}
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[880px] flex-1 px-5 pb-24 pt-6 sm:px-8 sm:pt-8">
        <div>
          {/* Cover + title */}
          <div className="h-[120px] overflow-hidden rounded-[18px] sm:h-[150px]">
            <GeneratedCover
              seed={agent?.id ?? 'new-agent'}
              hue={hue}
              className={agent && !agent.isEnabled ? 'opacity-60' : undefined}
            />
          </div>
          <div className="mt-7 flex flex-col gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label={t('agents.form.name')}
              className="w-full bg-transparent font-serif text-[40px] font-normal leading-[1.05] tracking-[-0.025em] text-foreground outline-none placeholder:text-faint-foreground sm:text-[56px] sm:leading-[1.02]"
              placeholder={t('agents.form.namePlaceholder')}
            />
            <p className="font-mono text-xs leading-relaxed text-muted-foreground">
              {isNew ? (
                <>
                  {t('agents.newBadge')} · {metaLine}
                </>
              ) : agent ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className={`size-2 rounded-full ${agent.isEnabled ? 'bg-ai' : 'bg-faint-foreground'}`}
                    />
                    {agent.isEnabled ? t('appViews.agents.active') : t('appViews.agents.paused')}
                  </span>
                  {' · '}
                  {metaLine}
                  {' · '}
                  {t('agents.metadata.executions', { count: agent._count.actions })}
                  {lastAction && (
                    <>
                      {' · '}
                      <span className={lastAction.status === 'failure' ? 'text-destructive' : ''}>
                        {t('appViews.agents.lastStatusLine', {
                          status: t(`agents.status.${lastAction.status}`),
                        })}
                      </span>
                    </>
                  )}
                </>
              ) : null}
            </p>
          </div>

          <form id="agent-config-form" onSubmit={handleSubmit} className="mt-12 space-y-12">
            {/* Type */}
            <section aria-labelledby="agent-type-title">
              <h2
                id="agent-type-title"
                className="mb-3.5 flex items-center text-[15px] font-semibold text-foreground"
              >
                {t('agents.form.agentType')}
                <FieldHelp tooltip={t('agents.help.tooltips.agentType')} />
              </h2>
              <div
                role="radiogroup"
                aria-labelledby="agent-type-title"
                className="grid gap-2.5 sm:grid-cols-2"
              >
                {typeOptions.map((at) => {
                  const TypeIcon = at.icon
                  const active = type === at.value
                  return (
                    <button
                      key={at.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setType(at.value)}
                      className={`flex items-start gap-3 rounded-[14px] border bg-card px-3.5 py-3 text-start transition-[border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none ${
                        active ? 'border-foreground shadow-warm' : 'border-border hover:shadow-warm'
                      }`}
                    >
                      <TypeIcon
                        className={`mt-0.5 size-4 shrink-0 ${active ? 'text-foreground' : 'text-muted-foreground'}`}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-serif text-[17px] leading-snug text-foreground">
                          {t(at.labelKey)}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {t(at.descKey)}
                        </span>
                      </span>
                      {active && (
                        <Check className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden />
                      )}
                    </button>
                  )
                })}
              </div>
            </section>

            {/* Configuration */}
            <FormSection
              title={t('agents.form.configuration')}
              help={t('agents.help.tooltips.instructions')}
            >
              {type === 'researcher' ? (
                <FormRow
                  label={t('agents.form.researchTopic')}
                  help={t('agents.help.tooltips.researchTopic')}
                  htmlFor="agent-description"
                >
                  <input
                    id="agent-description"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className={inputCls}
                    placeholder={t('agents.form.researchTopicPlaceholder')}
                  />
                </FormRow>
              ) : (
                <FormRow
                  label={t('agents.form.description')}
                  help={t('agents.help.tooltips.description')}
                  htmlFor="agent-description"
                >
                  <input
                    id="agent-description"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className={inputCls}
                    placeholder={t('agents.form.descriptionPlaceholder')}
                  />
                </FormRow>
              )}

              {(type === 'scraper' || type === 'custom') && (
                <FormRow label={t('agents.form.urlsLabel')} help={t('agents.help.tooltips.urls')}>
                  <div className="space-y-1.5">
                    {urls.map((url, i) => (
                      <div key={i} className="flex items-center gap-1">
                        <input
                          type="url"
                          dir="ltr"
                          value={url}
                          onChange={(e) => updateUrl(i, e.target.value)}
                          className={inputCls}
                          placeholder="https://example.com"
                          aria-label={`${t('agents.form.urlsLabel')} ${i + 1}`}
                        />
                        {urls.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeUrl(i)}
                            className="text-muted-foreground hover:text-destructive"
                            aria-label={t('agents.actions.delete')}
                            title={t('agents.actions.delete')}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={addUrl}
                      className="-ms-2 text-muted-foreground"
                    >
                      <Plus />
                      {t('agents.form.addUrl')}
                    </Button>
                  </div>
                </FormRow>
              )}

              {showSourceNotebook && (
                <FormRow
                  label={t('agents.form.sourceNotebook')}
                  help={t('agents.help.tooltips.sourceNotebook')}
                >
                  <HierarchicalNotebookSelector
                    notebooks={notebooks.filter((nb: any) => !nb.trashedAt)}
                    selectedId={sourceNotebookId || null}
                    onSelect={(id) => {
                      setSourceNotebookId(id)
                      setSourceNoteIds([])
                    }}
                    placeholder={t('agents.form.selectNotebook')}
                    size="sm"
                  />
                </FormRow>
              )}

              {(type === 'slide-generator' || type === 'excalidraw-generator') &&
                sourceNotebookId &&
                noteOptions.length > 0 && (
                  <FormRow
                    label={t('agents.form.selectNotes')}
                    help={t('agents.help.tooltips.selectNotes')}
                    hint={
                      sourceNoteIds.length > 0
                        ? tp('agents.form.notesSelected', sourceNoteIds.length)
                        : undefined
                    }
                  >
                    <div className="max-h-52 overflow-y-auto rounded-[12px] border border-border bg-card py-1">
                      {noteOptions.map((note) => {
                        const isSelected = sourceNoteIds.includes(note.id)
                        return (
                          <button
                            key={note.id}
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            onClick={() => {
                              setSourceNoteIds((prev) =>
                                isSelected
                                  ? prev.filter((id) => id !== note.id)
                                  : [...prev, note.id],
                              )
                            }}
                            className="flex w-full items-center gap-2.5 px-2.5 py-1.5 text-start text-[13px] text-foreground transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                          >
                            <span
                              className={`flex size-4 shrink-0 items-center justify-center rounded-[4px] border ${isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-input'}`}
                            >
                              {isSelected && <Check className="size-3" />}
                            </span>
                            <span className="truncate">{note.title}</span>
                          </button>
                        )
                      })}
                    </div>
                  </FormRow>
                )}

              {type === 'slide-generator' && (
                <FormRow
                  label={t('agents.form.slideTheme')}
                  help={t('agents.help.tooltips.slideTheme')}
                  htmlFor="agent-slide-theme"
                >
                  <SelectBox>
                    <select
                      id="agent-slide-theme"
                      value={resolveSlideTheme(slideTheme) ?? ''}
                      onChange={(e) => setSlideTheme(e.target.value)}
                      className={selectCls}
                    >
                      <option value="">{t('agents.form.slideThemeDefault')}</option>
                      {Object.values(SLIDE_THEMES).map((theme) => (
                        <option key={theme.id} value={theme.id}>
                          {theme.label[language === 'fr' ? 'fr' : 'en']} —{' '}
                          {theme.hint[language === 'fr' ? 'fr' : 'en']}
                        </option>
                      ))}
                    </select>
                  </SelectBox>
                </FormRow>
              )}

              {type === 'excalidraw-generator' && (
                <>
                  <FormRow label={t('agents.form.excalidrawDiagramType')}>
                    <div
                      role="radiogroup"
                      aria-label={t('agents.form.excalidrawDiagramType')}
                      className="flex flex-wrap gap-1.5"
                    >
                      {(
                        [
                          { id: 'auto', labelKey: 'agents.form.excalidrawDiagramTypeAuto' },
                          {
                            id: 'flowchart',
                            labelKey: 'agents.form.excalidrawDiagramTypeFlowchart',
                          },
                          { id: 'mindmap', labelKey: 'agents.form.excalidrawDiagramTypeMindmap' },
                          {
                            id: 'org-chart',
                            labelKey: 'agents.form.excalidrawDiagramTypeOrgChart',
                          },
                          { id: 'timeline', labelKey: 'agents.form.excalidrawDiagramTypeTimeline' },
                          {
                            id: 'process-map',
                            labelKey: 'agents.form.excalidrawDiagramTypeProcessMap',
                          },
                          {
                            id: 'architecture-cloud',
                            labelKey: 'agents.form.excalidrawDiagramTypeArchitectureCloud',
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={excalidrawType === opt.id}
                          onClick={() => setExcalidrawType(opt.id)}
                          className={choiceCls(excalidrawType === opt.id)}
                        >
                          {t(opt.labelKey)}
                        </button>
                      ))}
                    </div>
                  </FormRow>
                  <FormRow label={t('agents.form.excalidrawDiagramStyle')}>
                    <div
                      role="radiogroup"
                      aria-label={t('agents.form.excalidrawDiagramStyle')}
                      className={segmentedTrackClass}
                    >
                      {(
                        [
                          { id: 'default', labelKey: 'agents.form.excalidrawDiagramStyleDefault' },
                          {
                            id: 'sketch-plus',
                            labelKey: 'agents.form.excalidrawDiagramStyleSketchPlus',
                          },
                          { id: 'austere', labelKey: 'agents.form.excalidrawDiagramStyleAustere' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={excalidrawStyle === opt.id}
                          onClick={() => setExcalidrawStyle(opt.id)}
                          className={segmentClass(excalidrawStyle === opt.id)}
                        >
                          {t(opt.labelKey)}
                        </button>
                      ))}
                    </div>
                  </FormRow>
                </>
              )}

              {type !== 'slide-generator' && type !== 'excalidraw-generator' && (
                <FormRow
                  label={t('agents.form.targetNotebook')}
                  help={t('agents.help.tooltips.targetNotebook')}
                >
                  <HierarchicalNotebookSelector
                    notebooks={notebooks.filter((nb: any) => !nb.trashedAt)}
                    selectedId={targetNotebookId || null}
                    onSelect={(id) => setTargetNotebookId(id)}
                    placeholder={t('agents.form.inbox')}
                    size="sm"
                  />
                </FormRow>
              )}

              <FormRow
                label={t('agents.form.instructions')}
                help={t('agents.help.tooltips.instructions')}
                htmlFor="agent-instructions"
                stacked
              >
                <textarea
                  id="agent-instructions"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  rows={6}
                  className="w-full resize-y rounded-[12px] border border-input bg-card px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-faint-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20"
                  placeholder={t('agents.form.instructionsPlaceholder')}
                />
              </FormRow>
            </FormSection>

            {/* Schedule */}
            <FormSection
              title={t('appViews.agents.schedule')}
              help={t('agents.help.tooltips.frequency')}
            >
              <FormRow label={t('agents.form.frequency')} htmlFor="agent-frequency">
                <SelectBox>
                  <select
                    id="agent-frequency"
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value)}
                    className={selectCls}
                  >
                    <option value="manual">{t('agents.frequencies.manual')}</option>
                    <option value="hourly">{t('agents.frequencies.hourly')}</option>
                    <option value="daily">{t('agents.frequencies.daily')}</option>
                    <option value="weekly">{t('agents.frequencies.weekly')}</option>
                    <option value="monthly">{t('agents.frequencies.monthly')}</option>
                  </select>
                </SelectBox>
              </FormRow>
              {frequency === 'weekly' && (
                <FormRow label={t('agents.schedule.dayOfWeek')} htmlFor="agent-day">
                  <SelectBox>
                    <select
                      id="agent-day"
                      value={scheduledDay}
                      onChange={(e) => setScheduledDay(Number(e.target.value))}
                      className={selectCls}
                    >
                      {[
                        { value: 0, label: t('agents.schedule.days.mon') },
                        { value: 1, label: t('agents.schedule.days.tue') },
                        { value: 2, label: t('agents.schedule.days.wed') },
                        { value: 3, label: t('agents.schedule.days.thu') },
                        { value: 4, label: t('agents.schedule.days.fri') },
                        { value: 5, label: t('agents.schedule.days.sat') },
                        { value: 6, label: t('agents.schedule.days.sun') },
                      ].map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </SelectBox>
                </FormRow>
              )}
              {frequency === 'monthly' && (
                <FormRow label={t('agents.schedule.dayOfMonth')} htmlFor="agent-day">
                  <SelectBox>
                    <select
                      id="agent-day"
                      value={scheduledDay}
                      onChange={(e) => setScheduledDay(Number(e.target.value))}
                      className={selectCls}
                    >
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </SelectBox>
                </FormRow>
              )}
              {frequency !== 'manual' && frequency !== 'hourly' && (
                <FormRow label={t('agents.schedule.time')} htmlFor="agent-time" hint={timezone}>
                  <input
                    id="agent-time"
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className={`${inputCls} w-32 tabular-nums`}
                  />
                </FormRow>
              )}
            </FormSection>

            {/* Options */}
            {type !== 'slide-generator' && type !== 'excalidraw-generator' && (
              <FormSection title={t('agents.form.options')}>
                <FormRow
                  label={t('agents.form.notifyEmail')}
                  hint={t('agents.form.notifyEmailHint')}
                  htmlFor="agent-notify"
                  inline
                >
                  <Switch
                    id="agent-notify"
                    checked={notifyEmail}
                    onCheckedChange={setNotifyEmail}
                  />
                </FormRow>
                <FormRow
                  label={t('agents.form.includeImages')}
                  hint={t('agents.form.includeImagesHint')}
                  htmlFor="agent-images"
                  inline
                >
                  <Switch
                    id="agent-images"
                    checked={includeImages}
                    onCheckedChange={setIncludeImages}
                  />
                </FormRow>
              </FormSection>
            )}

            {/* Advanced */}
            {type !== 'slide-generator' && type !== 'excalidraw-generator' && (
              <section>
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  aria-expanded={showAdvanced}
                  className="-ms-1 inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-[15px] font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showAdvanced ? (
                    <ChevronUp className="size-3.5" />
                  ) : (
                    <ChevronDown className="size-3.5" />
                  )}
                  {t('agents.form.advancedMode')}
                </button>

                {showAdvanced && (
                  <div className="mt-3 border-t border-border">
                    <FormRow
                      label={t('agents.tools.title')}
                      help={t('agents.help.tooltips.tools')}
                      hint={
                        selectedTools.length > 0
                          ? tp('agents.tools.selected', selectedTools.length)
                          : undefined
                      }
                    >
                      <div className="flex flex-wrap gap-1.5">
                        {availableTools.map((at) => {
                          const ToolIcon = at.icon
                          const isSelected = selectedTools.includes(at.id)
                          return (
                            <button
                              key={at.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => {
                                setSelectedTools((prev) =>
                                  isSelected ? prev.filter((t) => t !== at.id) : [...prev, at.id],
                                )
                              }}
                              className={choiceCls(isSelected)}
                            >
                              <ToolIcon className="size-3.5 shrink-0" aria-hidden />
                              <span>{t(at.labelKey)}</span>
                            </button>
                          )
                        })}
                      </div>
                    </FormRow>

                    {selectedTools.length > 0 && (
                      <FormRow
                        label={t('agents.tools.maxSteps')}
                        help={t('agents.help.tooltips.maxSteps')}
                        htmlFor="agent-max-steps"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-faint-foreground tabular-nums">3</span>
                          <input
                            id="agent-max-steps"
                            type="range"
                            min={3}
                            max={50}
                            value={maxSteps}
                            onChange={(e) => setMaxSteps(Number(e.target.value))}
                            className="flex-1 accent-primary"
                          />
                          <span className="text-xs text-faint-foreground tabular-nums">50</span>
                          <span className="w-8 text-end text-sm font-medium text-foreground tabular-nums">
                            {maxSteps}
                          </span>
                        </div>
                      </FormRow>
                    )}
                  </div>
                )}
              </section>
            )}

            {!isNew && (
              <section className="border-t border-border pt-6">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleDelete}
                  className="-ms-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 />
                  {t('agents.actions.delete')}
                </Button>
              </section>
            )}
          </form>
        </div>
      </div>
    </motion.div>
  )
}

function FormSection({
  title,
  help,
  children,
}: {
  title: string
  help?: string
  children: React.ReactNode
}) {
  return (
    <section>
      <h2 className="mb-1.5 flex items-center text-[15px] font-semibold text-foreground">
        {title}
        {help ? <FieldHelp tooltip={help} /> : null}
      </h2>
      <div className="divide-y divide-border border-t border-border">{children}</div>
    </section>
  )
}

function FormRow({
  label,
  hint,
  help,
  htmlFor,
  stacked,
  inline,
  children,
}: {
  label: string
  hint?: string
  help?: string
  htmlFor?: string
  /** Control below the label (long text). */
  stacked?: boolean
  /** Label and control stay on one line, even on mobile (switches). */
  inline?: boolean
  children: React.ReactNode
}) {
  const layout = stacked
    ? 'flex flex-col gap-2.5'
    : inline
      ? 'flex items-center justify-between gap-6'
      : 'grid gap-2 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:items-start sm:gap-8'
  return (
    <div className={`py-4 ${layout}`}>
      <div className={`min-w-0 ${!stacked && !inline ? 'sm:pt-1.5' : ''}`}>
        <div className="flex items-center">
          <label htmlFor={htmlFor} className="text-[13px] font-medium text-foreground">
            {label}
          </label>
          {help ? <FieldHelp tooltip={help} /> : null}
        </div>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <div className={inline ? 'shrink-0' : 'min-w-0'}>{children}</div>
    </div>
  )
}

function SelectBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      {children}
      <ChevronDown
        className="pointer-events-none absolute end-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </div>
  )
}
