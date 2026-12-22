'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Database,
  Globe,
  Info,
  Palette,
  Plug,
  SlidersHorizontal,
  Sparkles,
  TerminalSquare,
  UserRound,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'

type SettingsSectionId =
  | 'general'
  | 'profile'
  | 'appearance'
  | 'ai'
  | 'data'
  | 'published'
  | 'integrations'
  | 'mcp'
  | 'about'

interface NavItem {
  id: SettingsSectionId
  labelKey: string
  icon: LucideIcon
}

/** Sections grouped by theme. `null` group label = untitled tail group (About). */
const NAV_GROUPS: { labelKey: string | null; items: NavItem[] }[] = [
  {
    labelKey: 'appViews.settings.nav.account',
    items: [
      { id: 'general', labelKey: 'generalSettings.title', icon: SlidersHorizontal },
      { id: 'profile', labelKey: 'profile.title', icon: UserRound },
    ],
  },
  {
    labelKey: 'appViews.settings.nav.workspace',
    items: [
      { id: 'appearance', labelKey: 'appearance.title', icon: Palette },
      { id: 'ai', labelKey: 'aiSettings.title', icon: Sparkles },
      { id: 'data', labelKey: 'dataManagement.title', icon: Database },
      { id: 'published', labelKey: 'settings.publishedTitle', icon: Globe },
    ],
  },
  {
    labelKey: 'appViews.settings.nav.connections',
    items: [
      { id: 'integrations', labelKey: 'integrations.title', icon: Plug },
      { id: 'mcp', labelKey: 'mcpSettings.title', icon: TerminalSquare },
    ],
  },
  {
    labelKey: null,
    items: [{ id: 'about', labelKey: 'about.title', icon: Info }],
  },
]

const SETTINGS_SECTION_IDS: SettingsSectionId[] = NAV_GROUPS.flatMap((g) =>
  g.items.map((i) => i.id),
)

/** Page title for each section: the page's own name, not "Settings". */
export const SETTINGS_TITLE_KEYS: Record<SettingsSectionId, string> = Object.fromEntries(
  NAV_GROUPS.flatMap((g) => g.items.map((i) => [i.id, i.labelKey])),
) as Record<SettingsSectionId, string>

export function settingsSectionFromPath(pathname: string | null): SettingsSectionId {
  const seg = pathname?.split('/')[2] ?? ''
  return (SETTINGS_SECTION_IDS as string[]).includes(seg) ? (seg as SettingsSectionId) : 'general'
}

/**
 * Settings navigation.
 * - ≥ xl: a column inside the canvas, grouped (Account, Workspace, Connected services), sticky.
 * - below: the same pages as a vertical list, every page visible, rows 44 px high.
 */
export function SettingsNav({ className }: { className?: string }) {
  const pathname = usePathname()
  const { t } = useLanguage()
  const active = settingsSectionFromPath(pathname)

  const label = (key: string) => t(key)

  return (
    <>
      {/* Column (xl and up) */}
      <nav aria-label={t('settings.title')} className={cn('hidden xl:block', className)}>
        <div className="sticky top-8 flex flex-col gap-5">
          {NAV_GROUPS.map((group, gi) => (
            <div key={group.labelKey ?? gi} className="flex flex-col gap-0.5">
              {group.labelKey ? (
                <p className="px-2.5 pb-1.5 text-xs font-medium text-muted-foreground">
                  {label(group.labelKey)}
                </p>
              ) : null}
              {group.items.map((item) => {
                const isActive = item.id === active
                const Icon = item.icon
                return (
                  <Link
                    key={item.id}
                    href={`/settings/${item.id}`}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
                      isActive
                        ? 'bg-shell-active font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-shell-hover hover:text-foreground',
                    )}
                  >
                    <Icon
                      aria-hidden
                      className={cn(
                        'size-[15px] shrink-0',
                        isActive ? 'text-foreground' : 'text-muted-foreground',
                      )}
                    />
                    <span className="truncate">{label(item.labelKey)}</span>
                  </Link>
                )
              })}
            </div>
          ))}
        </div>
      </nav>

      {/* Vertical list (below xl) */}
      <nav aria-label={t('settings.title')} className={cn('xl:hidden', className)}>
        <div className="divide-y divide-border rounded-2xl border border-border bg-card">
          {NAV_GROUPS.map((group, gi) => (
            <ul key={group.labelKey ?? gi} className="p-1">
              {group.items.map((item) => {
                const isActive = item.id === active
                const Icon = item.icon
                return (
                  <li key={item.id}>
                    <Link
                      href={`/settings/${item.id}`}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
                        isActive
                          ? 'bg-shell-active font-medium text-foreground'
                          : 'text-foreground hover:bg-shell-hover',
                      )}
                    >
                      <Icon
                        aria-hidden
                        className={cn(
                          'size-4 shrink-0',
                          isActive ? 'text-foreground' : 'text-muted-foreground',
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate">{label(item.labelKey)}</span>
                      <ChevronRight
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                      />
                    </Link>
                  </li>
                )
              })}
            </ul>
          ))}
        </div>
      </nav>
    </>
  )
}
