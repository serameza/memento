'use client'

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { motion, AnimatePresence } from 'motion/react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Download,
  Edit2,
  FileText,
  LayoutGrid,
  List,
  MoreHorizontal,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { segmentedTrackClass, segmentClass } from '@/components/view-header'
import dynamic from 'next/dynamic'
import { useLanguage } from '@/lib/i18n'
import { toast } from 'sonner'
import { usePlural } from '@/lib/i18n/use-plural'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import {
  useBrainstormSession,
  useBrainstormSessions,
  useCreateBrainstorm,
  useExpandIdea,
  useDismissIdea,
  useConvertIdea,
  useExportBrainstorm,
  useFinalizeBrainstorm,
  useDeleteBrainstorm,
  useJoinBrainstorm,
  useAddManualIdea,
  useBrainstormActivity,
  useStarIdea,
  useSummarizeBrainstorm,
  useRenameBrainstormSession,
} from '@/hooks/use-brainstorm'
import { useBrainstormSocket } from '@/hooks/use-brainstorm-socket'
import { PresenceAvatars } from '@/components/brainstorm/live-cursors'
import { BrainstormShareDialog } from '@/components/brainstorm/brainstorm-share-dialog'
import { GhostCursor } from '@/components/brainstorm/ghost-cursor'
import { PlaybackBar } from '@/components/brainstorm/playback-bar'
import { SessionList } from '@/components/brainstorm/session-list'
import { SessionPanel } from '@/components/brainstorm/session-panel'
import { IdeaDetail } from '@/components/brainstorm/idea-detail'
import { branchHue, branchLabel, isProposal } from '@/components/brainstorm/branch-colors'
import type { CanvasIdea } from '@/components/brainstorm/wave-canvas'
import type { BrainstormIdea, BrainstormActivityItem } from '@/types/brainstorm'

const WaveCanvas = dynamic(
  () =>
    import('@/components/brainstorm/wave-canvas').then((m) => ({
      default: m.WaveCanvas,
    })),
  { ssr: false },
)

const TOAST_CLASS =
  'fixed bottom-6 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-2xl border border-border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-warm'

function useIsDesktop() {
  const [desktop, setDesktop] = useState(true)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const sync = () => setDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return desktop
}

export function BrainstormPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t, language } = useLanguage()
  const tp = usePlural()
  const { requestAiConsent } = useAiConsent()
  const { data: authSession } = useSession()
  const isDesktop = useIsDesktop()
  const urlSessionId = searchParams.get('session')
  const urlSeed = searchParams.get('seed')
  const urlSourceNoteId = searchParams.get('sourceNoteId')
  const urlInviteToken = searchParams.get('invite')

  const [seedInput, setSeedInput] = useState('')
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | null>(null)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(urlSessionId)
  const [autoStarted, setAutoStarted] = useState(false)

  useEffect(() => {
    if (urlSessionId !== activeSessionId) {
      setActiveSessionId(urlSessionId)
      setSelectedIdeaId(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSessionId])

  const [showShareDialog, setShowShareDialog] = useState(false)

  const { data: sessions, isLoading: sessionsLoading } = useBrainstormSessions()
  const { data: sessionResult, isLoading: sessionLoading } = useBrainstormSession(activeSessionId)
  const session = sessionResult?.session || null
  const sessionMeta = sessionResult?.meta
  const isGuest = sessionMeta?.role === 'guest'
  const isOwner = sessionMeta?.role === 'owner'
  const canEdit = sessionMeta?.canEdit ?? true
  const createBrainstorm = useCreateBrainstorm()
  const expandIdea = useExpandIdea(activeSessionId || '')
  const dismissIdea = useDismissIdea(activeSessionId || '')
  const convertIdea = useConvertIdea(activeSessionId || '')
  const exportBrainstorm = useExportBrainstorm(activeSessionId || '')
  const finalizeBrainstorm = useFinalizeBrainstorm(activeSessionId || '')
  const deleteBrainstorm = useDeleteBrainstorm()
  const joinMutation = useJoinBrainstorm()
  const addManualIdea = useAddManualIdea(activeSessionId || '')
  const { data: activities } = useBrainstormActivity(activeSessionId)
  const starIdea = useStarIdea(activeSessionId || '')
  const summarize = useSummarizeBrainstorm(activeSessionId || '')
  const renameSession = useRenameBrainstormSession(activeSessionId || '')
  const [impactToast, setImpactToast] = useState<{
    notesEnriched: number
    notesMarkedDry: number
  } | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exportToast, setExportToast] = useState<{
    noteTitle: string
    notebookName: string
  } | null>(null)
  const [convertToast, setConvertToast] = useState<{ noteTitle: string; noteId: string } | null>(
    null,
  )
  const [remoteMove, setRemoteMove] = useState<{
    ideaId: string
    x: number
    y: number
    _seq: number
  } | null>(null)
  const [playbackIdeas, setPlaybackIdeas] = useState<CanvasIdea[] | null>(null)
  const [viewMode, setViewMode] = useState<'canvas' | 'list'>('canvas')
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [summaryText, setSummaryText] = useState<string | null>(null)
  const [pptxLoading, setPptxLoading] = useState(false)
  const [pptxError, setPptxError] = useState<string | null>(null)
  const [renamingSession, setRenamingSession] = useState<string | null>(null)
  const [renameInput, setRenameInput] = useState('')
  const canvasWrapRef = useRef<HTMLDivElement>(null)

  const moveSeq = useRef(0)
  const {
    others: socketOthers,
    moveCursor,
    activities: socketActivities,
    socketRef,
    aiProcessingNodeId,
  } = useBrainstormSocket(
    activeSessionId,
    authSession?.user?.id || null,
    authSession?.user?.name || null,
    useCallback((data: { ideaId: string; positionX: number; positionY: number }) => {
      moveSeq.current++
      setRemoteMove({
        ideaId: data.ideaId,
        x: data.positionX,
        y: data.positionY,
        _seq: moveSeq.current,
      })
    }, []),
  )

  const mergedActivities: BrainstormActivityItem[] = useMemo(() => {
    const restActivities: BrainstormActivityItem[] = (activities || []) as BrainstormActivityItem[]
    const socketActs = (socketActivities || []).map((a: any) => ({
      id: `${a.userId}-${a.action}-${Date.now()}-${Math.random()}`,
      action: a.action,
      details: a.details,
      createdAt: new Date().toISOString(),
      user: { name: a.userName || null, image: null },
    }))
    const seen = new Set<string>()
    const merged = [...socketActs, ...restActivities]
    return merged
      .filter((a) => {
        const key = `${a.action}-${a.user?.name}-${a.details?.ideaTitle || ''}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .slice(0, 50)
  }, [activities, socketActivities])

  const selectedIdea = useMemo(() => {
    if (!selectedIdeaId || !session) return null
    return session.ideas.find((i) => i.id === selectedIdeaId) || null
  }, [selectedIdeaId, session])

  // A note's "Brainstorm this idea" only pre-fills the idea: creating a session calls
  // the AI, so it starts on the user's click.
  useEffect(() => {
    if (urlSeed && !autoStarted && !activeSessionId) {
      setAutoStarted(true)
      setSeedInput(urlSeed)
    }
  }, [urlSeed, autoStarted, activeSessionId])

  useEffect(() => {
    if (urlInviteToken && !autoStarted) {
      setAutoStarted(true)
      joinMutation
        .mutateAsync(urlInviteToken)
        .then((result) => {
          setActiveSessionId(result.sessionId)
          router.replace('/brainstorm?session=' + result.sessionId)
        })
        .catch(() => toast.error(t('general.error')))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlInviteToken])

  const openSession = (id: string | null) => {
    setActiveSessionId(id)
    setSelectedIdeaId(null)
    setPlaybackIdeas(null)
    setSummaryText(null)
    router.replace(id ? '/brainstorm?session=' + id : '/brainstorm')
  }

  const handleStartBrainstorm = async (seed?: string) => {
    const input = seed || seedInput
    if (!input.trim()) return
    if (!(await requestAiConsent())) return
    try {
      const fromNote =
        urlSeed && input.trim() === urlSeed.trim() ? urlSourceNoteId || undefined : undefined
      const result = await createBrainstorm.mutateAsync({
        seedIdea: input.trim(),
        sourceNoteId: fromNote,
        locale: language,
      })
      setSeedInput('')
      openSession(result.session.id)
    } catch {
      toast.error(t('general.error'))
    }
  }

  const handleDelete = async (sessionId: string) => {
    if (!window.confirm(t('appViews.brainstorm.deleteConfirm'))) return
    try {
      await deleteBrainstorm.mutateAsync(sessionId)
      if (activeSessionId === sessionId) openSession(null)
    } catch {
      toast.error(t('general.error'))
    }
  }

  const handleDeepen = async (idea: BrainstormIdea) => {
    try {
      await expandIdea.mutateAsync({ ideaId: idea.id, locale: language })
    } catch {
      toast.error(t('general.error'))
    }
  }

  const handleDismiss = async (ideaId: string) => {
    try {
      await dismissIdea.mutateAsync(ideaId)
      if (selectedIdeaId === ideaId) setSelectedIdeaId(null)
    } catch {
      toast.error(t('general.error'))
    }
  }

  const handleConvert = async (idea: BrainstormIdea) => {
    try {
      const result = await convertIdea.mutateAsync(idea.id)
      if (result?.id) {
        setConvertToast({ noteTitle: result.title || idea.title, noteId: result.id })
        setTimeout(() => {
          setConvertToast(null)
          router.push(`/home?openNote=${result.id}`)
        }, 2000)
      }
    } catch {
      toast.error(t('general.error'))
    }
  }

  const handleExportPptx = async () => {
    if (!activeSessionId) return
    setPptxLoading(true)
    setPptxError(null)
    try {
      const res = await fetch(`/api/brainstorm/${activeSessionId}/export-pptx`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!res.ok) throw new Error(t('brainstorm.pptxError'))
      const blob = await res.blob()
      const disposition = res.headers.get('Content-Disposition') || ''
      const match = disposition.match(/filename="([^"]+)"/)
      const filename = match?.[1] || 'brainstorm.pptx'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err: any) {
      setPptxError(err?.message || t('brainstorm.pptxError'))
      setTimeout(() => setPptxError(null), 4000)
    } finally {
      setPptxLoading(false)
    }
  }

  const handleExport = async () => {
    setExportError(null)
    try {
      const result = await exportBrainstorm.mutateAsync()
      if (result?.id) {
        const notebookName = result._notebookName || t('brainstorm.exportDefaultNotebookName')
        setExportToast({
          noteTitle: result.title || t('brainstorm.exportDefaultNoteTitle'),
          notebookName,
        })
        setTimeout(() => {
          setExportToast(null)
          router.push(`/home?openNote=${result.id}`)
        }, 2000)
        return
      }
      const impact = await finalizeBrainstorm.mutateAsync()
      if (impact) {
        setImpactToast(impact)
        setTimeout(() => setImpactToast(null), 5000)
      }
    } catch (err: any) {
      setExportError(err?.message || t('brainstorm.exportFailedMessage'))
      setTimeout(() => setExportError(null), 4000)
    }
  }

  const handlePositionUpdate = async (id: string, pos: { x: number; y: number }) => {
    if (!activeSessionId) return
    socketRef.current?.emit('idea:moved', {
      ideaId: id,
      positionX: pos.x,
      positionY: pos.y,
      userId: authSession?.user?.id || '',
    })
    try {
      await fetch(`/api/brainstorm/${activeSessionId}/update-position`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ideaId: id, positionX: pos.x, positionY: pos.y }),
      })
    } catch {
      toast.error(t('general.error'))
    }
  }

  const handleCreateIdea = useCallback(
    ({ title, parentIdeaId }: { title: string; parentIdeaId?: string }) => {
      addManualIdea.mutate({ title, parentIdeaId, locale: language })
    },
    [addManualIdea, language],
  )

  const handleStarIdea = async (ideaId: string) => {
    try {
      await starIdea.mutateAsync(ideaId)
    } catch {
      toast.error(t('general.error'))
    }
  }

  const handleSummarize = async () => {
    setSummaryOpen(true)
    if (summaryText) return
    try {
      const text = await summarize.mutateAsync(language)
      setSummaryText(text)
    } catch {
      setSummaryText(null)
    }
  }

  const handleRenameSession = async () => {
    if (!renameInput.trim() || renameInput.trim() === session?.seedIdea) {
      setRenamingSession(null)
      return
    }
    try {
      await renameSession.mutateAsync(renameInput.trim())
    } catch {
      toast.error(t('general.error'))
    }
    setRenamingSession(null)
  }

  const openNote = (id: string) => router.push(`/home?openNote=${id}`)

  const isGenerating = createBrainstorm.isPending || expandIdea.isPending
  const visibleIdeas = session ? session.ideas.filter((i) => i.status !== 'dismissed') : []
  const canvasIdeas: CanvasIdea[] = playbackIdeas
    ? playbackIdeas.filter((i) => i.status !== 'dismissed')
    : visibleIdeas

  // People of the session: me, who is online, who wrote an idea.
  const people = useMemo(() => {
    const list: { id: string; name: string; online?: boolean }[] = []
    const seen = new Set<string>()
    const add = (
      id: string | null | undefined,
      name: string | null | undefined,
      online = false,
    ) => {
      if (!id || !name || seen.has(id)) return
      seen.add(id)
      list.push({ id, name, online })
    }
    add(authSession?.user?.id, authSession?.user?.name, true)
    for (const o of socketOthers) add(o.userId, o.name, true)
    for (const i of session?.ideas ?? []) add(i.creator?.id, i.creator?.name)
    return list
  }, [authSession?.user?.id, authSession?.user?.name, socketOthers, session?.ideas])

  // ── Landing: sessions as cards ──
  if (!activeSessionId) {
    return (
      <SessionList
        sessions={sessions as any}
        loading={sessionsLoading}
        seedInput={seedInput}
        onSeedChange={setSeedInput}
        onStart={handleStartBrainstorm}
        isGenerating={createBrainstorm.isPending}
        onOpen={(id) => openSession(id)}
        t={t}
        language={language}
      />
    )
  }

  const startedAt = session ? new Date(session.createdAt) : null
  const startedToday = startedAt ? startedAt.toDateString() === new Date().toDateString() : false
  const notebookName = session
    ? session.seedIdea.length > 40
      ? session.seedIdea.substring(0, 40).trim() + '…'
      : session.seedIdea
    : ''
  const developTitle = selectedIdea
    ? t('appViews.brainstorm.develop')
    : t('appViews.brainstorm.developHint')

  const detail = selectedIdea ? (
    <IdeaDetail
      idea={selectedIdea}
      t={t}
      canEdit={canEdit && !playbackIdeas}
      isGuest={isGuest}
      onClose={() => setSelectedIdeaId(null)}
      onStar={() => handleStarIdea(selectedIdea.id)}
      starPending={starIdea.isPending}
      onDeepen={() => handleDeepen(selectedIdea)}
      deepenPending={expandIdea.isPending}
      onConvert={() => handleConvert(selectedIdea)}
      convertPending={convertIdea.isPending}
      onDismiss={() => handleDismiss(selectedIdea.id)}
      onOpenNote={openNote}
    />
  ) : null

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      {/* Session header */}
      <header className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-b border-border px-4 pt-4 pb-4 md:px-7 md:pt-[22px] md:pb-[18px]">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => openSession(null)}
          aria-label={t('appViews.brainstorm.back')}
          title={t('appViews.brainstorm.back')}
          className="size-9 rounded-[10px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-[18px] rtl:rotate-180" />
        </Button>
        <div className="min-w-0 flex-1 basis-[240px]">
          <p className="truncate font-mono text-xs text-muted-foreground">
            {t('appViews.brainstorm.kicker')}
            {session && (
              <>
                {' · '}
                {t('appViews.brainstorm.metaIdeas', { count: visibleIdeas.length })}
                {startedAt && (
                  <>
                    {' · '}
                    {startedToday
                      ? t('appViews.brainstorm.metaStartedAt', {
                          time: startedAt.toLocaleTimeString(language, {
                            hour: '2-digit',
                            minute: '2-digit',
                          }),
                        })
                      : t('appViews.brainstorm.metaStartedOn', {
                          date: startedAt.toLocaleDateString(language, {
                            day: 'numeric',
                            month: 'long',
                          }),
                        })}
                  </>
                )}
              </>
            )}
          </p>
          <h1
            dir="auto"
            className="mt-0.5 line-clamp-2 text-balance font-serif text-[26px] font-normal leading-[1.1] tracking-[-0.02em] text-foreground md:text-[34px]"
          >
            {session?.seedIdea ?? ' '}
          </h1>
        </div>

        {session && (
          <div className="flex flex-wrap items-center gap-2">
            <PresenceAvatars
              people={people}
              label={t('appViews.brainstorm.participants', {
                names: people.map((p) => p.name).join(', '),
              })}
            />
            {!isGuest && (
              <Button
                variant="outline"
                onClick={() => setShowShareDialog(true)}
                className="h-[34px] rounded-full px-3.5 font-normal"
              >
                {t('brainstorm.invite')}
              </Button>
            )}
            {canEdit && (
              <Button
                variant="ai"
                onClick={() => selectedIdea && handleDeepen(selectedIdea)}
                disabled={!selectedIdea || expandIdea.isPending || !!playbackIdeas}
                title={developTitle}
                className="h-[34px] px-3.5 font-normal"
              >
                {expandIdea.isPending ? (
                  <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                {t('appViews.brainstorm.develop')}
              </Button>
            )}
            {!isGuest && (
              <Button
                variant="ink"
                onClick={handleExport}
                disabled={exportBrainstorm.isPending}
                className="h-[34px] px-4"
              >
                {t('appViews.brainstorm.convertToNotes')}
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-[34px] rounded-full text-muted-foreground hover:text-foreground"
                  aria-label={t('appViews.brainstorm.moreActions')}
                  title={t('appViews.brainstorm.moreActions')}
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                {!isGuest && (
                  <DropdownMenuItem
                    className="gap-2"
                    onSelect={() => {
                      setRenamingSession(session.id)
                      setRenameInput(session.seedIdea)
                    }}
                  >
                    <Edit2 className="size-3.5 text-muted-foreground" />
                    {t('brainstorm.renameSession')}
                  </DropdownMenuItem>
                )}
                {!isGuest && (
                  <DropdownMenuItem
                    className="gap-2"
                    disabled={pptxLoading}
                    onSelect={handleExportPptx}
                  >
                    <Download className="size-3.5 text-muted-foreground" />
                    {t('brainstorm.downloadPptxDesc')}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="gap-2" onSelect={() => openSession(null)}>
                  <Plus className="size-3.5 text-muted-foreground" />
                  {t('appViews.brainstorm.newSession')}
                </DropdownMenuItem>
                {isOwner && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="gap-2 text-destructive focus:text-destructive"
                      onSelect={() => handleDelete(session.id)}
                    >
                      <Trash2 className="size-3.5" />
                      {t('appViews.brainstorm.deleteSession')}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        {/* Canvas */}
        <div
          ref={canvasWrapRef}
          className="relative h-[64vh] min-h-[440px] shrink-0 md:h-auto md:min-h-0 md:min-w-0 md:flex-1 md:shrink"
        >
          {sessionLoading ? (
            <div
              className="absolute inset-0 flex items-center justify-center bg-surface-subtle"
              aria-busy="true"
            >
              <div className="size-5 animate-spin rounded-full border-2 border-border border-t-foreground motion-reduce:animate-none" />
            </div>
          ) : !session ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface-subtle px-6 text-center">
              <p className="text-sm font-medium text-foreground">
                {t('appViews.brainstorm.notFound')}
              </p>
              <Button variant="ink" className="mt-4 h-9 px-4" onClick={() => openSession(null)}>
                {t('appViews.brainstorm.back')}
              </Button>
            </div>
          ) : viewMode === 'list' ? (
            <div className="h-full space-y-6 overflow-y-auto bg-surface-subtle px-4 pt-16 pb-6">
              {[...new Set(canvasIdeas.map((i) => i.waveNumber || 1))].sort().map((wave) => {
                const waveIdeas = canvasIdeas.filter((i) => (i.waveNumber || 1) === wave)
                return (
                  <section key={wave}>
                    <h2 className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <span
                        className="size-2 rounded-[3px]"
                        style={{ background: branchHue(wave).solid }}
                        aria-hidden
                      />
                      {branchLabel(wave, t)}
                      <span className="font-mono tabular-nums">{waveIdeas.length}</span>
                    </h2>
                    <div className="flex flex-col gap-2">
                      {waveIdeas.map((idea) => (
                        <button
                          key={idea.id}
                          type="button"
                          onClick={() => setSelectedIdeaId(idea.id)}
                          className={cn(
                            'flex w-full items-start gap-2 rounded-[14px] border px-4 py-3 text-start transition-shadow duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            isProposal(idea)
                              ? 'border-dashed border-ai/45 bg-ai-soft'
                              : 'border-border bg-card',
                            selectedIdeaId === idea.id && 'shadow-warm',
                          )}
                        >
                          <span
                            dir="auto"
                            className="min-w-0 flex-1 text-start font-serif text-[17px] leading-[1.35] text-foreground"
                          >
                            {idea.title}
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5 pt-1">
                            {idea.isStarred && (
                              <Star className="size-3 fill-warning text-warning" />
                            )}
                            {idea.status === 'converted' && (
                              <Check className="size-3 text-success" />
                            )}
                            <ChevronRight className="size-3.5 text-muted-foreground rtl:rotate-180" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                )
              })}
            </div>
          ) : (
            <WaveCanvas
              seedIdea={session.seedIdea}
              sourceNoteTitle={session.sourceNote?.title ?? null}
              ideas={canvasIdeas}
              selectedNodeId={selectedIdeaId}
              onNodeSelect={setSelectedIdeaId}
              onPositionUpdate={handlePositionUpdate}
              onCreateIdea={handleCreateIdea}
              onKeep={(id) => handleStarIdea(id)}
              onDiscard={(id) => handleDismiss(id)}
              remoteMove={remoteMove}
              canEdit={canEdit}
              readOnly={!!playbackIdeas}
              others={socketOthers}
              moveCursor={moveCursor}
              overlay={
                activeSessionId ? (
                  <PlaybackBar
                    sessionId={activeSessionId}
                    onSnapshotSelect={(ideas) => {
                      setSelectedIdeaId(null)
                      setPlaybackIdeas(ideas)
                    }}
                    onExitPlayback={() => setPlaybackIdeas(null)}
                  />
                ) : null
              }
            />
          )}

          {session && (
            <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2 md:hidden">
              <div
                className={cn(
                  segmentedTrackClass,
                  'pointer-events-auto border border-border bg-card shadow-warm md:hidden',
                )}
                role="radiogroup"
                aria-label={t('appViews.brainstorm.viewMode')}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={viewMode === 'canvas'}
                  onClick={() => setViewMode('canvas')}
                  className={segmentClass(viewMode === 'canvas')}
                >
                  <LayoutGrid className="size-3.5" /> {t('brainstorm.viewCanvas')}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                  className={segmentClass(viewMode === 'list')}
                >
                  <List className="size-3.5" /> {t('brainstorm.viewList')}
                </button>
              </div>
            </div>
          )}

          <GhostCursor
            isActive={isGenerating || !!aiProcessingNodeId}
            targetId={aiProcessingNodeId || (expandIdea.isPending ? selectedIdeaId : null)}
            containerRef={canvasWrapRef}
          />
        </div>

        {/* Panel */}
        {session && (
          <aside
            aria-label={
              selectedIdea && isDesktop ? selectedIdea.title : t('appViews.brainstorm.panelLabel')
            }
            className="w-full shrink-0 border-t border-border md:w-[320px] md:overflow-y-auto md:border-t-0 md:border-s"
          >
            {isDesktop && detail ? (
              detail
            ) : (
              <SessionPanel
                ideas={visibleIdeas}
                activities={mergedActivities}
                t={t}
                language={language}
                canSummarize={!isGuest}
                onSummarize={handleSummarize}
                summarizing={summarize.isPending}
                notebookName={notebookName}
                exportedNote={session.exportedNote}
                onOpenNote={openNote}
              />
            )}
          </aside>
        )}
      </div>

      {/* Mobile: the selected idea slides up */}
      <AnimatePresence>
        {!isDesktop && detail && (
          <motion.aside
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            aria-label={selectedIdea?.title}
            className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex max-h-[72vh] flex-col rounded-t-[20px] border-t border-border bg-popover shadow-warm"
          >
            <div className="flex shrink-0 justify-center pt-2.5 pb-1">
              <div className="h-1 w-9 rounded-full bg-border" />
            </div>
            <div className="flex-1 overflow-y-auto">{detail}</div>
          </motion.aside>
        )}
      </AnimatePresence>

      {activeSessionId && session && (
        <BrainstormShareDialog
          open={showShareDialog}
          onOpenChange={setShowShareDialog}
          sessionId={activeSessionId}
          seedIdea={session.seedIdea}
          isPublic={session.isPublic || false}
          guestCanEdit={session.guestCanEdit || false}
        />
      )}

      {/* AI summary */}
      <Dialog open={summaryOpen} onOpenChange={setSummaryOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-serif text-[26px] font-normal leading-tight tracking-[-0.015em]">
              <Sparkles className="size-4 text-ai" />
              {t('brainstorm.exportModalTitle')}
            </DialogTitle>
          </DialogHeader>
          {summarize.isPending ? (
            <div
              className="flex items-center justify-center gap-2 py-8 text-sm text-ai"
              role="status"
            >
              <span className="flex gap-1" aria-hidden>
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.2 }}
                    className="size-1 rounded-full bg-ai"
                  />
                ))}
              </span>
              {t('brainstorm.generating')}
            </div>
          ) : summaryText ? (
            <p className="font-serif text-[18px] leading-[1.55] text-body-ink">{summaryText}</p>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('brainstorm.summaryError')}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            {summaryText && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSummaryText(null)
                  handleSummarize()
                }}
                className="rounded-full text-muted-foreground hover:text-foreground"
              >
                {t('brainstorm.regenerateSummary')}
              </Button>
            )}
            <div className="ms-auto flex items-center gap-2">
              <Button
                variant="outline"
                className="h-9 rounded-full"
                onClick={handleExportPptx}
                disabled={pptxLoading || summarize.isPending}
                title={t('brainstorm.downloadPptxDesc')}
              >
                {pptxLoading ? (
                  <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
                ) : (
                  <Download className="size-3.5" />
                )}
                {t('brainstorm.downloadPptx')}
              </Button>
              <Button
                variant="ink"
                className="h-9 px-4"
                onClick={() => {
                  setSummaryOpen(false)
                  handleExport()
                }}
                disabled={exportBrainstorm.isPending || summarize.isPending}
              >
                <FileText className="size-3.5" />
                {t('brainstorm.exportAsNote')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Rename session */}
      <Dialog
        open={!!renamingSession}
        onOpenChange={(open) => {
          if (!open) setRenamingSession(null)
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif text-[26px] font-normal leading-tight tracking-[-0.015em]">
              {t('brainstorm.renameSession')}
            </DialogTitle>
          </DialogHeader>
          <input
            autoFocus
            type="text"
            aria-label={t('brainstorm.renameSession')}
            value={renameInput}
            onChange={(e) => setRenameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleRenameSession()
              if (e.key === 'Escape') setRenamingSession(null)
            }}
            className="h-10 w-full rounded-xl border border-border bg-background px-3.5 font-serif text-[17px] text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
          />
          <div className="mt-1 flex justify-end gap-2">
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setRenamingSession(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="ink"
              className="px-4"
              onClick={handleRenameSession}
              disabled={renameSession.isPending}
            >
              {t('common.save')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AnimatePresence>
        {impactToast && (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            role="status"
            className={TOAST_CLASS}
          >
            <span>
              {impactToast.notesEnriched === 0 && impactToast.notesMarkedDry === 0 ? (
                t('brainstorm.linkCopied')
              ) : (
                <>
                  {impactToast.notesEnriched > 0 &&
                    tp('brainstorm.impactNotesEnriched', impactToast.notesEnriched)}
                  {impactToast.notesEnriched > 0 &&
                    impactToast.notesMarkedDry > 0 &&
                    t('brainstorm.impactSeparator')}
                  {impactToast.notesMarkedDry > 0 &&
                    tp('brainstorm.impactNotesMarkedDry', impactToast.notesMarkedDry)}
                </>
              )}
            </span>
            <button
              onClick={() => setImpactToast(null)}
              className="text-muted-foreground hover:text-foreground"
              aria-label={t('common.close')}
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {(exportError || pptxError) && (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            role="alert"
            className={TOAST_CLASS}
          >
            <AlertCircle className="size-4 shrink-0 text-destructive" />
            <span>{exportError || pptxError}</span>
            <button
              onClick={() => {
                setExportError(null)
                setPptxError(null)
              }}
              className="text-muted-foreground hover:text-foreground"
              aria-label={t('common.close')}
            >
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {(exportToast || convertToast) && (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            role="status"
            className={TOAST_CLASS}
          >
            <Check className="size-4 shrink-0 text-success" />
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-medium">
                {exportToast ? exportToast.noteTitle : convertToast!.noteTitle}
              </span>
              <span className="text-xs text-muted-foreground">
                {exportToast
                  ? `${t('brainstorm.exportNotebookPrefix')} ${exportToast.notebookName}`
                  : t('brainstorm.noteCreated')}
              </span>
            </div>
            <span className="ms-3 text-xs text-muted-foreground">
              {t('brainstorm.exportOpening')}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
