'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import {
  getDefaultDashboardLayout,
  resetDashboardLayout,
  DASHBOARD_CATEGORY_ORDER,
  DASHBOARD_WIDGET_META,
  catalogByCategory,
  isWidgetVisible,
  normalizeDashboardLayout,
  reorderWidgets,
  setWidgetVisibility,
  setWidgetSize,
  widgetSize,
  type DashboardLayout,
  type DashboardWidgetId,
  type DashboardWidgetSize,
} from '@/lib/dashboard/layout'
import { toast } from 'sonner'

/**
 * Saved dashboard layout (which modules are shown, and their order), loaded from and written to
 * /api/dashboard/layout. Same persistence as the former widget grid.
 */
export function useDashboardLayout() {
  const { t } = useLanguage()
  const [layout, setLayout] = useState<DashboardLayout>(() => getDefaultDashboardLayout())
  const [loaded, setLoaded] = useState(false)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    fetch('/api/dashboard/layout', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.layout) {
          const normalized = normalizeDashboardLayout(json.layout)
          setLayout(normalized)
          const incomingVersion =
            typeof (json.layout as { version?: number })?.version === 'number'
              ? (json.layout as { version: number }).version
              : 0
          if (incomingVersion < normalized.version) {
            fetch('/api/dashboard/layout', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ layout: normalized }),
            }).catch(() => {})
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true))
  }, [])

  const persistLayout = useCallback((next: DashboardLayout, immediate = false) => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    const save = () => {
      fetch('/api/dashboard/layout', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ layout: next }),
      }).catch(() => {})
    }
    if (immediate) save()
    else saveTimer.current = setTimeout(save, 600)
  }, [])

  const applyLayout = useCallback(
    (next: DashboardLayout, immediate = false) => {
      const normalized = normalizeDashboardLayout(next)
      setLayout(normalized)
      persistLayout(normalized, immediate)
    },
    [persistLayout],
  )

  const toggle = useCallback(
    (id: DashboardWidgetId) => {
      const visible = isWidgetVisible(layout, id)
      if (visible) {
        applyLayout(setWidgetVisibility(layout, id, false))
      } else {
        const maxOrder = Math.max(...layout.widgets.map((w) => w.order), 0)
        applyLayout({
          ...layout,
          widgets: layout.widgets.map((w) =>
            w.id === id ? { ...w, visible: true, order: maxOrder + 1 } : w,
          ),
        })
      }
    },
    [applyLayout, layout],
  )

  const hide = useCallback(
    (id: DashboardWidgetId) => {
      applyLayout(setWidgetVisibility(layout, id, false))
    },
    [applyLayout, layout],
  )

  /** Move `id` to the place of `overId` in the grid. */
  const move = useCallback(
    (id: DashboardWidgetId, overId: DashboardWidgetId) => {
      applyLayout(reorderWidgets(layout, id, overId))
    },
    [applyLayout, layout],
  )

  const resize = useCallback(
    (id: DashboardWidgetId, size: DashboardWidgetSize) => {
      applyLayout(setWidgetSize(layout, id, size))
    },
    [applyLayout, layout],
  )

  const sizeOf = useCallback((id: DashboardWidgetId) => widgetSize(layout, id), [layout])

  const reset = useCallback(() => {
    const fresh = resetDashboardLayout()
    setLayout(fresh)
    persistLayout(fresh, true)
    toast.success(t('homeDashboard.widgetResetDone'))
  }, [persistLayout, t])

  const isVisible = useCallback((id: DashboardWidgetId) => isWidgetVisible(layout, id), [layout])

  return { layout, loaded, isVisible, toggle, hide, move, resize, sizeOf, reset }
}

/**
 * "Customise" : choose the modules of the briefing (one switch each). Opening it also puts
 * the page in edit mode, where the modules are moved, resized and hidden (see the board).
 */
export function DashboardCustomizeMenu({
  layout,
  onToggle,
  onReset,
  onOpen,
}: {
  layout: DashboardLayout
  onToggle: (id: DashboardWidgetId) => void
  onReset: () => void
  /** The menu was opened: the page enters the edit mode. */
  onOpen?: () => void
}) {
  const { t } = useLanguage()
  const catalog = catalogByCategory(layout)

  return (
    <Popover
      onOpenChange={(open) => {
        if (open) onOpen?.()
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 rounded-full border border-border px-3 text-body-ink hover:bg-surface-subtle hover:text-foreground data-[state=open]:bg-surface-subtle"
        >
          <SlidersHorizontal className="size-3.5" />
          <span className="max-sm:sr-only">{t('homeDashboard.widgetCustomize')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6} className="w-[min(360px,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p className="text-[13px] font-medium text-foreground">
            {t('homeDashboard.widgetCatalogTitle')}
          </p>
          <Button variant="ghost" size="xs" onClick={onReset} className="text-muted-foreground">
            <RotateCcw />
            {t('homeDashboard.widgetReset')}
          </Button>
        </div>
        <div className="max-h-[min(65vh,520px)] overflow-y-auto px-2 py-2 custom-scrollbar">
          {DASHBOARD_CATEGORY_ORDER.map((category) => {
            const ids = catalog[category]
            if (ids.length === 0) return null
            return (
              <div key={category} className="mb-2 last:mb-0">
                <p className="px-2 pb-1 pt-2 text-xs font-medium text-muted-foreground">
                  {t(`homeDashboard.widgetCategories.${category}`)}
                </p>
                <ul>
                  {ids.map((id) => {
                    const meta = DASHBOARD_WIDGET_META[id]
                    const active = isWidgetVisible(layout, id)
                    const labelId = `dashboard-module-${id}`
                    return (
                      <li
                        key={id}
                        className="group/module flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent"
                      >
                        <div className="min-w-0 flex-1">
                          <p id={labelId} className="truncate text-[13px] text-foreground">
                            {t(`homeDashboard.widgets.${id}`)}
                          </p>
                          <p
                            className="truncate text-xs text-muted-foreground"
                            title={t(`homeDashboard.widgetDescriptions.${id}`)}
                          >
                            {t(`homeDashboard.widgetDescriptions.${id}`)}
                          </p>
                        </div>
                        <Switch
                          checked={active}
                          disabled={meta.required}
                          onCheckedChange={() => !meta.required && onToggle(id)}
                          aria-labelledby={labelId}
                          className="shrink-0"
                        />
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
