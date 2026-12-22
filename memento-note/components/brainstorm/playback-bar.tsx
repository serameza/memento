'use client'

import React, { useState, useCallback, useRef, useEffect } from 'react'
import { motion } from 'motion/react'
import { Play, Pause, SkipBack, SkipForward, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react'
import { useBrainstormSnapshots } from '@/hooks/use-brainstorm'
import { useLanguage } from '@/lib/i18n'
interface SnapshotIdea {
  id: string
  title: string
  waveNumber: number
  positionX: number | null
  positionY: number | null
  parentIdeaId: string | null
  noveltyScore: number | null
  createdByType: string | null
  status: string
}

interface Snapshot {
  id: string
  step: number
  label: string | null
  ideaGraph: string
  createdAt: string
}

interface PlaybackBarProps {
  sessionId: string
  onSnapshotSelect: (ideas: SnapshotIdea[]) => void
  onExitPlayback: () => void
}

export function PlaybackBar({ sessionId, onSnapshotSelect, onExitPlayback }: PlaybackBarProps) {
  const { t } = useLanguage()
  const { data: snapshots } = useBrainstormSnapshots(sessionId)
  const [isOpen, setIsOpen] = useState(false)
  const [currentStep, setCurrentStep] = useState(-1)
  const [isPlaying, setIsPlaying] = useState(false)
  const playIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const parsedSnapshots: (Snapshot & { ideas: SnapshotIdea[] })[] = React.useMemo(() => {
    return (snapshots || []).map((s: Snapshot) => ({
      ...s,
      ideas: JSON.parse(s.ideaGraph) as SnapshotIdea[],
    }))
  }, [snapshots])

  const handleStepChange = useCallback(
    (step: number) => {
      if (step === -1) {
        setCurrentStep(-1)
        onExitPlayback()
        return
      }
      const snapshot = parsedSnapshots[step]
      if (snapshot) {
        setCurrentStep(step)
        onSnapshotSelect(snapshot.ideas)
      }
    },
    [parsedSnapshots, onSnapshotSelect, onExitPlayback],
  )

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false)
      if (playIntervalRef.current) clearInterval(playIntervalRef.current)
      return
    }

    setIsPlaying(true)
    const startStep = currentStep === -1 ? 0 : currentStep + 1
    let step = startStep

    playIntervalRef.current = setInterval(() => {
      if (step >= parsedSnapshots.length) {
        setIsPlaying(false)
        if (playIntervalRef.current) clearInterval(playIntervalRef.current)
        return
      }
      handleStepChange(step)
      step++
    }, 1500)
  }, [isPlaying, currentStep, parsedSnapshots.length, handleStepChange])

  useEffect(() => {
    return () => {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current)
    }
  }, [])

  if (!parsedSnapshots || parsedSnapshots.length === 0) return null

  const isLive = currentStep === -1
  const iconBtn =
    'flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40'

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-[min(26rem,calc(100vw-2rem))] max-w-full"
    >
      <div className="overflow-hidden rounded-[18px] border border-border bg-card shadow-warm">
        {isOpen && (
          <div className="border-b border-border px-3 pt-3 pb-2.5">
            <div className="flex items-center gap-1" dir="ltr">
              <button
                type="button"
                onClick={() => handleStepChange(Math.max(0, currentStep - 1))}
                disabled={currentStep <= 0}
                className={iconBtn}
                aria-label={t('appViews.brainstorm.playbackPrevious')}
                title={t('appViews.brainstorm.playbackPrevious')}
              >
                <SkipBack className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className={iconBtn + ' text-foreground'}
                aria-label={
                  isPlaying
                    ? t('appViews.brainstorm.playbackPause')
                    : t('appViews.brainstorm.playbackPlay')
                }
                title={
                  isPlaying
                    ? t('appViews.brainstorm.playbackPause')
                    : t('appViews.brainstorm.playbackPlay')
                }
              >
                {isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleStepChange(Math.min(parsedSnapshots.length - 1, currentStep + 1))
                }
                disabled={currentStep >= parsedSnapshots.length - 1}
                className={iconBtn}
                aria-label={t('appViews.brainstorm.playbackNext')}
                title={t('appViews.brainstorm.playbackNext')}
              >
                <SkipForward className="size-3.5" />
              </button>
              <input
                type="range"
                min={-1}
                max={parsedSnapshots.length - 1}
                value={currentStep}
                onChange={(e) => handleStepChange(parseInt(e.target.value))}
                aria-label={t('appViews.brainstorm.playback')}
                className="mx-2 h-1 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-muted accent-foreground"
              />
            </div>
            <div className="mt-2 flex gap-1 overflow-x-auto [scrollbar-width:none]">
              {parsedSnapshots.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleStepChange(idx)}
                  aria-pressed={idx === currentStep}
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    idx === currentStep
                      ? 'bg-foreground text-background'
                      : 'bg-muted text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {s.label
                    ? s.label.length > 20
                      ? s.label.substring(0, 20) + '…'
                      : s.label
                    : `#${idx + 1}`}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex h-10 items-center justify-between gap-2 ps-3.5 pe-1.5">
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            aria-expanded={isOpen}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={`size-1.5 shrink-0 rounded-full ${isLive ? 'bg-success' : isPlaying ? 'bg-warning' : 'bg-muted-foreground'}`}
              aria-hidden
            />
            <span className="shrink-0 text-[13px] font-medium text-foreground">
              {isLive ? t('brainstorm.liveStatus') : t('appViews.brainstorm.playback')}
            </span>
            <span className="truncate font-mono text-xs tabular-nums text-muted-foreground">
              {isLive
                ? t('brainstorm.playbackStepsCount', { count: parsedSnapshots.length })
                : t('brainstorm.playbackStep', {
                    current: currentStep + 1,
                    total: parsedSnapshots.length,
                  })}
              {!isLive && parsedSnapshots[currentStep]?.label
                ? ` · ${parsedSnapshots[currentStep].label}`
                : ''}
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-0.5">
            {!isLive && (
              <button
                type="button"
                onClick={() => handleStepChange(-1)}
                className={iconBtn}
                title={t('brainstorm.playbackReturnToLive')}
                aria-label={t('brainstorm.playbackReturnToLive')}
              >
                <RotateCcw className="size-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              aria-expanded={isOpen}
              aria-label={t('appViews.brainstorm.playback')}
              title={t('appViews.brainstorm.playback')}
              className={iconBtn}
            >
              {isOpen ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  )
}
