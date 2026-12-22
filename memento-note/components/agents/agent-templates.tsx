'use client'

import { useState } from 'react'
import { ArrowRight, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { segmentedTrackClass, segmentClass } from '@/components/view-header'

interface AgentTemplatesProps {
  onInstalled: () => void
  existingAgentNames: string[]
  /** Full width (no journal beside): four cards per row on large screens. */
  wide?: boolean
}

const templateConfig = [
  // Order matters: daily preparation and inbox sorting first.
  // ── Digests & summaries ──────────────────────────────────────────────────
  {
    id: 'morningBriefing',
    type: 'morning-briefing',
    roleKey: 'agents.defaultRoles.morningBriefing',
    category: 'digest',
    urls: [],
    frequency: 'daily',
    scheduledTime: '07:30',
  },
  {
    id: 'weeklyRecap',
    type: 'monitor',
    roleKey: 'agents.defaultRoles.monitor',
    category: 'digest',
    urls: [],
    frequency: 'weekly',
  },
  // ── Tools ────────────────────────────────────────────────────────────
  {
    id: 'inboxTriage',
    type: 'inbox-triage',
    roleKey: 'agents.defaultRoles.inboxTriage',
    category: 'tools',
    urls: [],
    frequency: 'daily',
    scheduledTime: '18:00',
  },
  {
    id: 'surveillant',
    type: 'monitor',
    roleKey: 'agents.defaultRoles.monitor',
    category: 'tools',
    urls: [],
    frequency: 'weekly',
  },
  {
    id: 'chercheur',
    type: 'researcher',
    roleKey: 'agents.defaultRoles.researcher',
    category: 'tools',
    urls: [],
    frequency: 'manual',
  },
  // ── Scrapers & monitoring ──────────────────────────────────────────────────
  {
    id: 'veilleAI',
    type: 'scraper',
    roleKey: 'agents.defaultRoles.scraper',
    category: 'veille',
    urls: [
      'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml',
      'https://techcrunch.com/category/artificial-intelligence/feed/',
      'https://feeds.arstechnica.com/arstechnica/technology-lab',
      'https://www.technologyreview.com/feed/',
      'https://www.wired.com/feed/',
      'https://korben.info/feed',
    ],
    frequency: 'weekly',
  },
  {
    id: 'veilleTech',
    type: 'scraper',
    roleKey: 'agents.defaultRoles.scraper',
    category: 'veille',
    urls: [
      'https://news.ycombinator.com/rss',
      'https://dev.to/feed',
      'https://www.producthunt.com/feed',
    ],
    frequency: 'daily',
  },
  {
    id: 'veilleDev',
    type: 'scraper',
    roleKey: 'agents.defaultRoles.scraper',
    category: 'veille',
    urls: [
      'https://dev.to/feed/tag/javascript',
      'https://dev.to/feed/tag/typescript',
      'https://dev.to/feed/tag/react',
    ],
    frequency: 'weekly',
  },
  // ── Generation ────────────────────────────────────────────────────────
  {
    id: 'slideGenerator',
    type: 'slide-generator',
    roleKey: 'agents.defaultRoles.slideGenerator',
    category: 'generate',
    urls: [],
    frequency: 'manual',
  },
  {
    id: 'excalidrawGenerator',
    type: 'excalidraw-generator',
    roleKey: 'agents.defaultRoles.excalidrawGenerator',
    category: 'generate',
    urls: [],
    frequency: 'manual',
  },
  {
    id: 'taskExtractor',
    type: 'task-extractor',
    roleKey: 'agents.defaultRoles.taskExtractor',
    category: 'generate',
    urls: [],
    frequency: 'manual',
  },
  {
    id: 'knowledgeSynthesis',
    type: 'researcher',
    roleKey: 'agents.defaultRoles.researcher',
    category: 'generate',
    urls: [],
    frequency: 'weekly',
  },
] as const

type CategoryId = 'all' | 'veille' | 'digest' | 'tools' | 'generate'

const CATEGORIES: { id: CategoryId; labelKey: string }[] = [
  { id: 'all', labelKey: 'agents.templates.categoryAll' },
  { id: 'digest', labelKey: 'agents.templates.categoryDigest' },
  { id: 'tools', labelKey: 'agents.templates.categoryTools' },
  { id: 'veille', labelKey: 'agents.templates.categoryWatch' },
  { id: 'generate', labelKey: 'agents.templates.categoryGenerate' },
]

const PREVIEW_COUNT = 4

function templateNameKey(id: string) {
  return `agents.templates.${id}.name`
}

function hasTranslatedName(t: (key: string) => string, id: string) {
  const key = templateNameKey(id)
  const name = t(key)
  return Boolean(name.trim()) && name !== key
}

export function AgentTemplates({ onInstalled, existingAgentNames, wide }: AgentTemplatesProps) {
  const { t } = useLanguage()
  const [installingId, setInstallingId] = useState<string | null>(null)
  const [activeCategory, setActiveCategory] = useState<CategoryId>('all')
  const [showAll, setShowAll] = useState(false)

  const handleInstall = async (tpl: (typeof templateConfig)[number]) => {
    setInstallingId(tpl.id)
    try {
      const { createAgent } = await import('@/app/actions/agent-actions')
      const nameKey = `agents.templates.${tpl.id}.name` as const
      const descKey = `agents.templates.${tpl.id}.description` as const
      const baseName = t(nameKey)
      let resolvedName = baseName
      if (existingAgentNames.includes(baseName)) {
        let n = 2
        while (existingAgentNames.includes(`${baseName} ${n}`)) n++
        resolvedName = `${baseName} ${n}`
      }

      const toolMap: Record<string, string[]> = {
        scraper: [],
        researcher: ['web_search', 'web_scrape', 'note_search', 'note_create'],
        monitor: ['note_search', 'note_read', 'note_create'],
        'slide-generator': [],
        'excalidraw-generator': [],
        'task-extractor': ['note_search', 'note_read', 'task_extract', 'note_create'],
        'morning-briefing': [],
        'inbox-triage': [],
        digest: ['note_search', 'note_read', 'note_create'],
        'auto-tagger': ['note_search', 'note_read'],
      }

      await createAgent({
        name: resolvedName,
        description: t(descKey),
        type: tpl.type,
        role: t(tpl.roleKey),
        sourceUrls: tpl.urls.length > 0 ? [...tpl.urls] : undefined,
        frequency: tpl.frequency,
        // Scheduled agents run at the user's local time, not the server's.
        scheduledTime: 'scheduledTime' in tpl ? tpl.scheduledTime : undefined,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        tools: toolMap[tpl.type] ?? [],
      })
      toast.success(t('agents.toasts.installSuccess', { name: resolvedName }))
      onInstalled()
    } catch {
      toast.error(t('agents.toasts.installError'))
    } finally {
      setInstallingId(null)
    }
  }

  const filtered = (
    activeCategory === 'all'
      ? templateConfig
      : templateConfig.filter((tpl) => tpl.category === activeCategory)
  )
    .filter((tpl) => hasTranslatedName(t, tpl.id))
    // Templates already installed go last: the preview shows what the user does not have yet.
    .map((tpl, order) => ({
      tpl,
      order,
      installed: existingAgentNames.includes(t(templateNameKey(tpl.id))),
    }))
    .sort((a, b) => Number(a.installed) - Number(b.installed) || a.order - b.order)
    .map(({ tpl }) => tpl)

  const visible = showAll ? filtered : filtered.slice(0, PREVIEW_COUNT)
  const hiddenCount = filtered.length - visible.length

  return (
    <div className="flex flex-col gap-3.5">
      {showAll && (
        <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
          <div
            role="radiogroup"
            aria-label={t('agents.templates.title')}
            className={segmentedTrackClass}
          >
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="radio"
                aria-checked={activeCategory === cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`${segmentClass(activeCategory === cat.id)} shrink-0 whitespace-nowrap`}
              >
                {t(cat.labelKey)}
              </button>
            ))}
          </div>
        </div>
      )}

      <ul className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${wide ? 'lg:grid-cols-4' : ''}`}>
        {visible.map((tpl) => {
          const isInstalling = installingId === tpl.id
          const nameKey = templateNameKey(tpl.id)
          const descKey = `agents.templates.${tpl.id}.description`

          return (
            <li
              key={tpl.id}
              className="group relative flex flex-col gap-1.5 rounded-[14px] bg-surface-subtle p-4 transition-shadow duration-150 ease-out focus-within:shadow-warm hover:shadow-warm motion-reduce:transition-none"
            >
              <h3 className="font-serif text-[19px] font-normal leading-[1.2] text-foreground">
                {t(nameKey)}
              </h3>
              <p className="line-clamp-3 text-[13px] leading-normal text-muted-foreground">
                {t(descKey)}
              </p>
              <button
                type="button"
                onClick={() => handleInstall(tpl)}
                disabled={isInstalling}
                className="mt-auto inline-flex items-center gap-1 self-start pt-1 text-[13px] font-medium text-primary outline-none after:absolute after:inset-0 after:rounded-[14px] focus-visible:after:ring-2 focus-visible:after:ring-ring disabled:opacity-60"
              >
                {isInstalling ? (
                  <Loader2
                    className="size-3.5 animate-spin motion-reduce:animate-none"
                    aria-hidden
                  />
                ) : null}
                {isInstalling ? t('agents.templates.installing') : t('agents.templates.install')}
                {!isInstalling && (
                  <ArrowRight
                    className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5 motion-reduce:transition-none"
                    aria-hidden
                  />
                )}
                <span className="sr-only"> — {t(nameKey)}</span>
              </button>
            </li>
          )
        })}
      </ul>

      {hiddenCount > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setShowAll(true)}
          className="-ms-2.5 self-start text-muted-foreground"
        >
          {t('agents.templates.seeAll')}
          <span className="tabular-nums">{hiddenCount}</span>
        </Button>
      )}
      {showAll && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setShowAll(false)
            setActiveCategory('all')
          }}
          className="-ms-2.5 self-start text-muted-foreground"
        >
          {t('agents.templates.showLess')}
        </Button>
      )}
    </div>
  )
}
