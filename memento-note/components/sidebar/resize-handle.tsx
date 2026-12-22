'use client'

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

const SIDEBAR_WIDTH_KEY = 'memento.sidebarWidth'
const SIDEBAR_WIDTH_DEFAULT = 272
const SIDEBAR_WIDTH_MIN = 232
const SIDEBAR_WIDTH_MAX = 400

const KEY_STEP = 16
const KEY_STEP_BIG = 48

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

function clampSidebarWidth(value: number): number {
  if (!Number.isFinite(value)) return SIDEBAR_WIDTH_DEFAULT
  return Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(value)))
}

/** Desktop width of the sidebar, remembered in this browser. Starts at the default so server and client agree. */
export function useSidebarWidth() {
  const [width, setWidthState] = useState(SIDEBAR_WIDTH_DEFAULT)

  useIsoLayoutEffect(() => {
    try {
      const stored = localStorage.getItem(SIDEBAR_WIDTH_KEY)
      if (stored !== null) setWidthState(clampSidebarWidth(Number(stored)))
    } catch {
      /* private mode */
    }
  }, [])

  const setWidth = useCallback((next: number) => {
    const value = clampSidebarWidth(next)
    setWidthState(value)
    try {
      if (value === SIDEBAR_WIDTH_DEFAULT) localStorage.removeItem(SIDEBAR_WIDTH_KEY)
      else localStorage.setItem(SIDEBAR_WIDTH_KEY, String(value))
    } catch {
      /* private mode */
    }
  }, [])

  return [width, setWidth] as const
}

type SidebarResizeHandleProps = {
  width: number
  isRtl: boolean
  /** Final width (end of a drag, key press, double-click reset): clamped, stored by the caller. */
  onCommit: (width: number) => void
}

/**
 * Drag handle on the inline-end edge of the sidebar (desktop only). An accessible separator:
 * arrows resize (Shift = bigger steps), Home / End jump to the limits, double-click resets.
 * While dragging, the width is written straight to the `--sidebar-w` variable of the sidebar
 * (no React render per pointer move); the value is committed once on release.
 */
export function SidebarResizeHandle({ width, isRtl, onCommit }: SidebarResizeHandleProps) {
  const { t } = useLanguage()
  const handleRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  /** The pointer actually moved since it went down: a plain click (or the clicks of a double-click) resizes nothing. */
  const movedRef = useRef(false)

  const asideOf = () => handleRef.current?.parentElement ?? null

  const preview = (value: number) => asideOf()?.style.setProperty('--sidebar-w', `${value}px`)

  const widthFromPointer = (clientX: number) => {
    const rect = asideOf()?.getBoundingClientRect()
    if (!rect) return width
    return clampSidebarWidth(isRtl ? rect.right - clientX : clientX - rect.left)
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    movedRef.current = false
    setDragging(true)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    movedRef.current = true
    preview(widthFromPointer(e.clientX))
  }

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId)
    if (!movedRef.current) return
    const next = widthFromPointer(e.clientX)
    preview(next)
    onCommit(next)
  }

  // While dragging, the whole page keeps the resize cursor and ignores text selection.
  useEffect(() => {
    if (!dragging) return
    const previousCursor = document.body.style.cursor
    const previousSelect = document.body.style.userSelect
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    return () => {
      document.body.style.cursor = previousCursor
      document.body.style.userSelect = previousSelect
    }
  }, [dragging])

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? KEY_STEP_BIG : KEY_STEP
    // The handle is on the inline-end edge: moving toward the end widens the sidebar.
    const grow = isRtl ? 'ArrowLeft' : 'ArrowRight'
    const shrink = isRtl ? 'ArrowRight' : 'ArrowLeft'
    let next: number | null = null
    if (e.key === grow) next = width + step
    else if (e.key === shrink) next = width - step
    else if (e.key === 'Home') next = SIDEBAR_WIDTH_MIN
    else if (e.key === 'End') next = SIDEBAR_WIDTH_MAX
    else if (e.key === 'Enter') next = SIDEBAR_WIDTH_DEFAULT
    if (next === null) return
    e.preventDefault()
    onCommit(next)
  }

  return (
    <div
      ref={handleRef}
      role="separator"
      aria-orientation="vertical"
      aria-label={t('sidebar.resizeSidebar')}
      aria-valuemin={SIDEBAR_WIDTH_MIN}
      aria-valuemax={SIDEBAR_WIDTH_MAX}
      aria-valuenow={width}
      aria-valuetext={`${width}px`}
      tabIndex={0}
      title={t('sidebarNav.resizeHint')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => onCommit(SIDEBAR_WIDTH_DEFAULT)}
      onKeyDown={onKeyDown}
      className="group/handle absolute inset-y-0 end-0 z-30 w-1.5 cursor-col-resize touch-none focus-visible:outline-none max-md:hidden"
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-y-3 end-0 w-0.5 rounded-full bg-transparent transition-colors duration-150 motion-reduce:transition-none',
          'group-hover/handle:bg-ring/50 group-focus-visible/handle:bg-ring',
          dragging && 'bg-ring',
        )}
      />
    </div>
  )
}
