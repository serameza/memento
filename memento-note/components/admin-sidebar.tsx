'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { AnimatePresence, motion } from 'motion/react'
import {
  LayoutDashboard,
  Users,
  Settings,
  ArrowLeft,
  User,
  LogOut,
  Brain,
  Coins,
  Globe,
  Menu,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'
import { performSignOut } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import { NotificationPanel } from '@/components/notification-panel'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { textDirection } from '@/lib/i18n/languages'

type NavItem = { titleKey: string; href: string; icon: LucideIcon }

const NAV_GROUPS: Array<{ labelKey: string; items: NavItem[] }> = [
  {
    labelKey: 'appViews.admin.nav.groupOperate',
    items: [
      { titleKey: 'admin.sidebar.dashboard', href: '/admin', icon: LayoutDashboard },
      { titleKey: 'admin.sidebar.users', href: '/admin/users', icon: Users },
      { titleKey: 'admin.sidebar.aiSpend', href: '/admin/ai-spend', icon: Coins },
    ],
  },
  {
    labelKey: 'appViews.admin.nav.groupProduct',
    items: [
      { titleKey: 'admin.sidebar.aiManagement', href: '/admin/ai', icon: Brain },
      { titleKey: 'admin.sidebar.published', href: '/admin/published', icon: Globe },
    ],
  },
]

/** Event that opens the admin drawer on small screens (same pattern as the app sidebar). */
const OPEN_EVENT = 'open-admin-sidebar'

function navItemIsActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false
  if (href === '/admin') return pathname === '/admin'
  // /admin/ai also covers /admin/ai-test
  if (href === '/admin/ai') return pathname.startsWith('/admin/ai')
  return pathname === href || pathname.startsWith(`${href}/`)
}

const rowClass = (active: boolean) =>
  cn(
    'group flex h-[34px] w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-[13px] transition-colors duration-150 motion-reduce:transition-none',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    active
      ? 'bg-shell-active font-medium text-foreground'
      : 'text-muted-foreground hover:bg-shell-hover hover:text-foreground',
  )

const footerIconButton =
  'relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-shell-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/**
 * Admin sidebar — same language as the app {@link Sidebar}: laid on the shell, brand in
 * serif, 34 px rows, bell and settings at the bottom. Drawer on small screens.
 * Links are plain <a>: RSC transitions between route groups trigger React #310.
 */
export function AdminSidebar({ className }: { className?: string }) {
  const pathname = usePathname()
  const { t, language } = useLanguage()
  const isRtl = textDirection(language) === 'rtl'
  const { data: session } = useSession()
  const user = session?.user
  const displayName = user?.name || user?.email || ''
  const initial = displayName ? displayName.charAt(0).toUpperCase() : '?'
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  useEffect(() => {
    const open = () => setIsMobileOpen(true)
    window.addEventListener(OPEN_EVENT, open)
    return () => window.removeEventListener(OPEN_EVENT, open)
  }, [])

  useEffect(() => {
    if (!isMobileOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isMobileOpen])

  const settingsActive = navItemIsActive(pathname, '/admin/settings')

  return (
    <>
      <AnimatePresence>
        {isMobileOpen && (
          <motion.div
            key="admin-sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[60] bg-black/40 md:hidden"
            onClick={() => setIsMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      <aside
        aria-label={t('appViews.admin.nav.label')}
        className={cn(
          'fixed inset-y-0 start-0 z-[70] flex h-full w-[280px] shrink-0 flex-col bg-shell text-foreground',
          'transition-transform duration-300 ease-out motion-reduce:transition-none',
          'md:relative md:z-auto md:w-60 md:translate-x-0',
          isMobileOpen
            ? 'translate-x-0 shadow-2xl'
            : isRtl
              ? 'translate-x-full'
              : '-translate-x-full',
          className,
        )}
      >
        {/* ── Brand ── */}
        <div className="shrink-0 px-2 pb-4 pt-3">
          <a
            href="/admin"
            className="flex min-w-0 items-center gap-2.5 rounded-md ps-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden
              className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px] bg-foreground font-serif text-lg italic leading-none text-background"
            >
              m
            </span>
            <span className="min-w-0">
              <span className="block truncate font-serif text-[21px] font-medium leading-none tracking-[-0.01em]">
                Memento
              </span>
              <span className="mt-1 block truncate text-xs text-muted-foreground">
                {t('appViews.admin.nav.brandSub')}
              </span>
            </span>
          </a>
        </div>

        {/* ── Navigation ── */}
        <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto px-2 pb-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.labelKey}>
              <p className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">
                {t(group.labelKey)}
              </p>
              <div className="space-y-px">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const active = navItemIsActive(pathname, item.href)
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={rowClass(active)}
                    >
                      <Icon
                        size={16}
                        aria-hidden
                        className={cn(
                          'shrink-0',
                          active
                            ? 'text-foreground'
                            : 'text-muted-foreground group-hover:text-foreground',
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate">{t(item.titleKey)}</span>
                    </a>
                  )
                })}
              </div>
            </div>
          ))}

          <div className="border-t border-shell-guide pt-4">
            <a href="/home" className={rowClass(false)}>
              <ArrowLeft
                size={16}
                aria-hidden
                className="shrink-0 text-muted-foreground group-hover:text-foreground rtl:-scale-x-100"
              />
              <span className="min-w-0 flex-1 truncate">{t('admin.backToApp')}</span>
            </a>
          </div>
        </nav>

        {/* ── Footer: account, bell, admin settings ── */}
        <div className="flex shrink-0 items-center gap-0.5 px-2 pb-2.5 pt-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t('sidebar.accountMenu')}
                title={displayName || undefined}
                className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-1 text-start transition-colors hover:bg-shell-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-xs font-semibold text-foreground ring-1 ring-border">
                  {initial}
                </span>
                <span className="min-w-0 truncate text-[13px] text-muted-foreground">
                  {user?.name || user?.email}
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-56">
              <DropdownMenuItem asChild>
                <a href="/settings/profile" className="flex cursor-pointer items-center gap-2">
                  <User className="h-4 w-4" />
                  {t('settings.profile')}
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href="/settings" className="flex cursor-pointer items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4" />
                  {t('nav.settings')}
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer text-destructive focus:text-destructive"
                onClick={() => performSignOut('/login')}
              >
                <LogOut className="me-2 h-4 w-4" />
                {t('auth.signOut')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <NotificationPanel variant="shell" />
          <a
            href="/admin/settings"
            className={cn(footerIconButton, settingsActive && 'bg-shell-active text-foreground')}
            title={t('admin.sidebar.settings')}
            aria-label={t('admin.sidebar.settings')}
            aria-current={settingsActive ? 'page' : undefined}
          >
            <Settings size={15} />
          </a>
        </div>
      </aside>
    </>
  )
}

/** Small-screen top bar of the admin canvas: opens the drawer. */
export function AdminMobileBar() {
  const { t } = useLanguage()
  return (
    <div className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-1 border-b border-border bg-background px-1.5 pt-[env(safe-area-inset-top)] md:hidden">
      <button
        type="button"
        aria-label={t('common.openNav')}
        title={t('common.openNav')}
        onClick={() => window.dispatchEvent(new CustomEvent(OPEN_EVENT))}
        className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Menu size={20} />
      </button>
      <span className="font-serif text-[17px] leading-none text-foreground">Memento</span>
      <span className="text-[13px] text-muted-foreground">
        · {t('appViews.admin.nav.brandSub')}
      </span>
    </div>
  )
}
