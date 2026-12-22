'use client'

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'

/** Class of a regular item of a sidebar context menu (13px, popover surface). */
export const menuItemClass =
  'flex w-full items-center gap-2.5 px-3 py-1.5 text-start text-[13px] hover:bg-accent focus-visible:bg-accent focus-visible:outline-none'

/** Class of a destructive item. */
export const menuDangerClass =
  'flex w-full items-center gap-2.5 px-3 py-1.5 text-start text-[13px] text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10 focus-visible:outline-none'

type MenuSurfaceProps = {
  /** Anchor point in viewport px. */
  x: number
  y: number
  /** The menu's inline-end edge sits on `x` (RTL, or a menu opened from a button at the end). */
  alignEnd?: boolean
  label: string
  onClose: () => void
  children: React.ReactNode
}

/**
 * The shell of a sidebar context menu (notes, notebooks): a popover surface rendered in a portal
 * (the sidebar is transformed on desktop, which breaks `position: fixed`), kept inside the
 * viewport, closed by outside press / blur / resize / wheel / Escape, with arrow-key navigation
 * over `[role="menuitem"]` and `[role="menuitemradio"]` children. Focus goes back to the row
 * that opened it.
 */
export function MenuSurface({ x, y, alignEnd, label, onClose, children }: MenuSurfaceProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x, y })
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  // Keep the menu inside the viewport.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const pad = 8
    const left = alignEnd ? x - r.width : x
    setPos({
      x: Math.max(pad, Math.min(left, window.innerWidth - r.width - pad)),
      y: Math.max(pad, Math.min(y, window.innerHeight - r.height - pad)),
    })
  }, [x, y, alignEnd])

  useEffect(() => {
    const el = ref.current
    const previous = document.activeElement as HTMLElement | null
    el?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus({ preventScroll: true })
    const onPointerDown = (e: PointerEvent) => {
      if (el && !el.contains(e.target as Node)) closeRef.current()
    }
    const close = () => closeRef.current()
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    window.addEventListener('wheel', close, { capture: true, passive: true })
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
      window.removeEventListener('wheel', close, { capture: true })
      // Back to the row that opened the menu (if focus is still inside the menu or lost).
      if (
        previous &&
        previous.isConnected &&
        (!document.activeElement ||
          document.activeElement === document.body ||
          el?.contains(document.activeElement))
      ) {
        previous.focus()
      }
    }
  }, [])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(i + 1) % items.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(i - 1 + items.length) % items.length]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      items[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      items[items.length - 1]?.focus()
    } else if (e.key === 'Tab') {
      onClose()
    }
  }

  return createPortal(
    <motion.div
      ref={ref}
      role="menu"
      aria-label={label}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.1 }}
      style={{ position: 'fixed', top: pos.y, left: pos.x, zIndex: 9999 }}
      className="min-w-[188px] overflow-hidden rounded-xl border border-border bg-popover py-1 text-popover-foreground shadow-lg"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={onKeyDown}
    >
      {children}
    </motion.div>,
    document.body,
  )
}
