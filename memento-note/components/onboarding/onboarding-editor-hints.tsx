'use client'

import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { useSession } from 'next-auth/react'
import { Slash, Link2, PanelRight, GraduationCap, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import type { LucideIcon } from 'lucide-react'
import { EDITOR_HINTS_EVENT, getEditorHintsState, setEditorHintsState } from './editor-hints-state'

// ── Tips ───────────────────────────────────────────────────────────────────
// Each one describes something that exists in the current editor: the "/" menu, "[[" note links,
// the inspector (button "Open the inspector") and the card creation it offers.

interface HintDef {
  icon: LucideIcon
  key: string
}

const HINTS: HintDef[] = [
  { icon: Slash, key: 'slash' },
  { icon: Link2, key: 'links' },
  { icon: PanelRight, key: 'inspector' },
  { icon: GraduationCap, key: 'flashcards' },
]

/** The rich-text editor only exists inside an open note. */
function isNoteOpen(): boolean {
  return document.querySelector('.ProseMirror[contenteditable="true"]') !== null
}

// ── Component ──────────────────────────────────────────────────────────────

/**
 * Writing tips: shown once, on the first note opened after the welcome wizard is finished.
 * Never together with the wizard (the wizard marks the tips "pending" only when it ends).
 */
export function OnboardingEditorHints() {
  const { data: session } = useSession()
  const { t } = useLanguage()

  const [visible, setVisible] = useState(false)
  const [index, setIndex] = useState(0)
  const seenRef = useRef(false)
  // Bumped when the wizard marks the tips "pending", so the watcher below starts at that moment.
  const [stateTick, setStateTick] = useState(0)

  const user = session?.user as any
  const userKey: string | null = session ? String(user?.id ?? user?.email ?? 'me') : null

  useEffect(() => {
    const bump = () => setStateTick((n) => n + 1)
    window.addEventListener(EDITOR_HINTS_EVENT, bump)
    return () => window.removeEventListener(EDITOR_HINTS_EVENT, bump)
  }, [])

  useEffect(() => {
    if (!userKey) return
    if (getEditorHintsState(userKey) !== 'pending') return

    let timer: ReturnType<typeof setTimeout> | undefined
    let shown = false
    const check = () => {
      if (seenRef.current) return
      if (isNoteOpen()) {
        if (shown || timer) return
        // Let the note settle before the card appears.
        timer = setTimeout(() => {
          timer = undefined
          if (!isNoteOpen()) return
          shown = true
          setIndex(0)
          setVisible(true)
        }, 900)
      } else {
        // The user left the note: the tips wait for the next one (they are not marked as seen).
        if (timer) {
          clearTimeout(timer)
          timer = undefined
        }
        if (shown) {
          shown = false
          setVisible(false)
        }
      }
    }
    const observer = new MutationObserver(check)
    observer.observe(document.body, { childList: true, subtree: true })
    check()
    return () => {
      observer.disconnect()
      if (timer) clearTimeout(timer)
    }
  }, [userKey, stateTick])

  function dismiss() {
    seenRef.current = true
    if (userKey) setEditorHintsState(userKey, 'done')
    setVisible(false)
  }

  const hints = HINTS
  const hint = hints[Math.min(index, hints.length - 1)]
  const Icon = hint.icon

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="editor-hints"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          role="complementary"
          aria-label={t('onboarding.editor_hints_title')}
          className="fixed bottom-24 end-4 z-[150] w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-border bg-card shadow-[0_24px_60px_-22px_rgb(36_30_24/0.34),0_2px_8px_-2px_rgb(36_30_24/0.08)] dark:shadow-[0_24px_60px_-22px_rgb(0_0_0/0.75)]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 py-2.5 pe-2 ps-4">
            <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Icon className="size-3.5" aria-hidden />
              {t('onboarding.editor_hints_title')}
            </p>
            <button
              type="button"
              onClick={dismiss}
              aria-label={t('general.close')}
              title={t('general.close')}
              className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>

          {/* Hint content */}
          <AnimatePresence mode="wait">
            <motion.div
              key={hint.key}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="px-4 pb-3"
            >
              <p className="font-serif text-[19px] leading-[1.25] text-foreground">
                {t(`onboarding.hint_${hint.key}_title`)}
              </p>
              <p className="mt-1 text-[13px] leading-[1.55] text-body-ink">
                {t(`onboarding.hint_${hint.key}_desc`, {
                  button: t('noteInspector.open'),
                  page: t('nav.revision'),
                })}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Navigation */}
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5">
            <span className="font-mono text-xs tabular-nums text-muted-foreground" dir="ltr">
              {index + 1}/{hints.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                disabled={index === 0}
                aria-label={t('general.previous')}
                className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5 rtl:-scale-x-100" aria-hidden />
              </button>
              {index < hints.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setIndex((i) => i + 1)}
                  aria-label={t('general.next')}
                  className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronRight className="size-3.5 rtl:-scale-x-100" aria-hidden />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={dismiss}
                  className="ms-1 flex h-7 items-center rounded-full bg-foreground px-3 text-xs font-medium text-background transition-colors hover:bg-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t('onboarding.editor_hints_got_it')}
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
