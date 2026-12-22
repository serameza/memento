import { describe, it, expect } from 'vitest'
import {
  getDefaultDashboardLayout,
  normalizeDashboardLayout,
  reorderWidgets,
  setWidgetSize,
  setWidgetVisibility,
  widgetSize,
  visibleWidgets,
} from '@/lib/dashboard/layout'

describe('dashboard layout: grid order and size', () => {
  it('gives old saved layouts a default size from their zone', () => {
    const old = getDefaultDashboardLayout()
    old.widgets.forEach((w) => {
      delete (w as { size?: number }).size
    })
    const layout = normalizeDashboardLayout(old)
    expect(widgetSize(layout, 'activity')).toBe(2)
    expect(widgetSize(layout, 'stats')).toBe(1)
  })

  it('keeps a chosen size', () => {
    const layout = normalizeDashboardLayout(setWidgetSize(getDefaultDashboardLayout(), 'stats', 2))
    expect(widgetSize(layout, 'stats')).toBe(2)
  })

  it('moves a module across the old zones and never moves the fixed ones', () => {
    let layout = getDefaultDashboardLayout()
    for (const id of ['activity', 'stats', 'pinned'] as const)
      layout = setWidgetVisibility(layout, id, true)
    const moved = normalizeDashboardLayout(reorderWidgets(layout, 'pinned', 'activity'))
    expect(visibleWidgets(moved).map((w) => w.id)).toEqual([
      'capture',
      'inbox',
      'resume',
      'pinned',
      'activity',
      'stats',
    ])
    expect(reorderWidgets(layout, 'capture', 'stats')).toBe(layout)
  })
})
