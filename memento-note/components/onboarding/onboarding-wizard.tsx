'use client'

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import { OnboardingStepStart } from './onboarding-step-start'
import { OnboardingStepAha } from './onboarding-step-aha'
import { setEditorHintsState } from './editor-hints-state'

async function markOnboardingComplete() {
  const res = await fetch('/api/user/me', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ onboardingCompleted: true }),
  })
  if (!res.ok) throw new Error('Failed to save onboarding state')
}

/**
 * Welcome of a new account: one screen, where the first note is written. The search screen only
 * follows when there is something to search (example or imported notes).
 */
export function OnboardingWizard() {
  const { data: session, update: updateSession } = useSession()
  const { language, t } = useLanguage()
  const router = useRouter()

  const [screen, setScreen] = useState<'start' | 'search'>('start')
  const [closed, setClosed] = useState(false)

  const user = session?.user as
    { id?: string; email?: string | null; onboardingCompleted?: boolean } | undefined
  const visible = !closed && user?.onboardingCompleted === false

  const finish = useCallback(async () => {
    setClosed(true)
    // The writing tips come next, on the first note opened: never while this screen is up.
    setEditorHintsState(String(user?.id ?? user?.email ?? 'me'), 'pending')
    try {
      await markOnboardingComplete()
      await updateSession({ onboardingCompleted: true })
    } catch (e) {
      console.error('[Onboarding] state not saved:', e)
    }
    // Example or imported notes arrived behind this screen: load the page with them.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (screen === 'search') window.location.assign('/home')
  }, [updateSession, user?.id, user?.email, screen])

  useEffect(() => {
    if (!visible) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void finish()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [visible, finish])

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="onboarding-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[200] flex items-end justify-center bg-black/40 dark:bg-black/65 sm:items-center sm:p-4"
        >
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            role="dialog"
            aria-modal="true"
            aria-label={t('appViews.onboarding.dialogLabel')}
            className={cn(
              'relative max-h-[94dvh] w-full overflow-y-auto border border-border bg-card px-6 pb-5 pt-8 sm:max-w-[480px] sm:px-9 sm:pb-6 sm:pt-9',
              'rounded-t-[22px] sm:rounded-[22px]',
              'shadow-[0_28px_70px_-24px_rgb(36_30_24/0.38),0_2px_8px_-2px_rgb(36_30_24/0.08)] dark:shadow-[0_28px_70px_-24px_rgb(0_0_0/0.75)]',
            )}
          >
            <button
              type="button"
              onClick={() => void finish()}
              className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t('onboarding.skip')}
              title={t('onboarding.skip')}
            >
              <X className="size-4" aria-hidden />
            </button>

            {screen === 'start' ? (
              <OnboardingStepStart
                onNoteCreated={(noteId) => {
                  void finish()
                  router.push(`/home?openNote=${encodeURIComponent(noteId)}`)
                }}
                onNotesAdded={() => setScreen('search')}
                onSkip={() => void finish()}
              />
            ) : (
              <OnboardingStepAha locale={language} onDone={() => void finish()} />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
