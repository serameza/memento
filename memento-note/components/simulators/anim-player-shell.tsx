'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react'
import { PageMd } from '@/components/interactive-page/page-md'
import { usePageContext } from '@/components/interactive-page/page-context'
import { fillLabel } from '@/lib/interactive-page/labels'
import type { AnimBeat, SimI18n } from '@/lib/simulators'
import { cn } from '@/lib/utils'

const WPM = 220
const STEP_FLOOR_MS = 1500
const STEP_CEIL_MS = 6000
const SPEEDS = [0.5, 1, 2, 4]

function stepDurationMs(speak: string, speed: number): number {
  const words = speak.trim().split(/\s+/).filter(Boolean).length
  const raw = words * (60_000 / WPM)
  return Math.min(STEP_CEIL_MS, Math.max(STEP_FLOOR_MS, raw)) / speed
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

type AnimPlayerShellProps = {
  beats: AnimBeat[]
  lang: string
  disclaimer?: SimI18n
  /** Scene renderer — receives the current beat index (0-based). */
  children: (stepIndex: number) => React.ReactNode
}

/**
 * Shared chrome for step-driven blocks (curated animations, derivations):
 * Play/Pause/Step/Reset/Speed + narration panel, controls in the language of the page.
 */
export function AnimPlayerShell({ beats, lang, disclaimer, children }: AnimPlayerShellProps) {
  const { labels } = usePageContext()
  const fr = lang.startsWith('fr')
  const reducedMotion = usePrefersReducedMotion()
  const [stepIndex, setStepIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Keyboard shortcuts only fire for the hovered/focused player. */
  const activeRef = useRef(false)

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => {
    clearTimer()
    if (!playing) return
    const beat = beats[stepIndex]
    if (!beat) return
    const speak = fr ? beat.speak.fr : beat.speak.en
    timerRef.current = setTimeout(
      () => {
        if (stepIndex >= beats.length - 1) {
          setPlaying(false)
          return
        }
        setStepIndex((s) => s + 1)
      },
      reducedMotion ? 250 : stepDurationMs(speak, speed),
    )
    return clearTimer
  }, [playing, stepIndex, beats, speed, fr, reducedMotion, clearTimer])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      // Multi-player pages: only the hovered/focused player answers the keyboard
      if (!activeRef.current) return
      if (e.code === 'Space') {
        e.preventDefault()
        setPlaying((p) => !p)
      } else if (e.code === 'ArrowRight') {
        e.preventDefault()
        setPlaying(false)
        setStepIndex((s) => Math.min(beats.length - 1, s + 1))
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault()
        setPlaying(false)
        setStepIndex((s) => Math.max(0, s - 1))
      } else if (e.code === 'KeyR') {
        e.preventDefault()
        setPlaying(false)
        setStepIndex(0)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [beats.length])

  const beat = beats[stepIndex]
  const speak = beat ? (fr ? beat.speak.fr : beat.speak.en) : ''

  return (
    <div
      className="ip-player"
      onPointerEnter={() => {
        activeRef.current = true
      }}
      onPointerLeave={() => {
        activeRef.current = false
      }}
      onFocusCapture={() => {
        activeRef.current = true
      }}
      onBlurCapture={() => {
        activeRef.current = false
      }}
    >
      <div className="ip-player-stage">{children(stepIndex)}</div>

      <div className="ip-player-bar">
        <div className="ip-player-btns">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? labels.pause : labels.play}
            title={playing ? labels.pause : labels.play}
            className="ip-player-btn is-primary"
          >
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false)
              setStepIndex((s) => Math.max(0, s - 1))
            }}
            aria-label={labels.previousStep}
            title={labels.previousStep}
            className="ip-player-btn"
            disabled={stepIndex === 0}
          >
            <StepBack size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false)
              setStepIndex((s) => Math.min(beats.length - 1, s + 1))
            }}
            aria-label={labels.nextStep}
            title={labels.nextStep}
            className="ip-player-btn"
            disabled={stepIndex >= beats.length - 1}
          >
            <StepForward size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false)
              setStepIndex(0)
            }}
            aria-label={labels.resetAct}
            title={labels.resetAct}
            className="ip-player-btn"
          >
            <RotateCcw size={16} />
          </button>
        </div>

        <span className="ip-player-count">
          {fillLabel(labels.stepOf, { current: stepIndex + 1, total: beats.length })}
        </span>

        <div className="ip-player-speed" role="group" aria-label={labels.speed}>
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              aria-pressed={speed === s}
              className={cn(speed === s && 'is-on')}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>

      <div className="ip-player-speak">
        <PageMd md={speak} />
      </div>

      {disclaimer ? <p className="ip-note">{fr ? disclaimer.fr : disclaimer.en}</p> : null}

      <noscript>
        <ol className="ip-noscript-list">
          {beats.map((b) => (
            <li key={b.id}>{fr ? b.speak.fr : b.speak.en}</li>
          ))}
        </ol>
      </noscript>
    </div>
  )
}
