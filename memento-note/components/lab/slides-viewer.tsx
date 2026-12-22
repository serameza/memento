'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  MessageSquareText,
  Palette,
  Play,
  Presentation,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { SLIDE_THEMES, resolveSlideTheme, type SlideThemeId } from '@/lib/slides/themes'

export type SlidesPayload = {
  type: 'slides'
  html: string
  title: string
  theme?: string
  slideCount?: number
  version?: number
  spec?: { slides?: Array<{ notes?: string }> }
}

const STAGE_W = 1280
const STAGE_H = 720

export function SlidesViewer({
  data,
  name,
  canvasId,
}: {
  data: SlidesPayload
  name: string
  canvasId?: string | null
}) {
  const { t, language } = useLanguage()
  const lang = language === 'fr' ? 'fr' : 'en'
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const [payload, setPayload] = useState(data)
  const [current, setCurrent] = useState(1)
  const [loaded, setLoaded] = useState(false)
  const [showNotes, setShowNotes] = useState(false)
  const [themeSaving, setThemeSaving] = useState(false)
  const [size, setSize] = useState({ w: 0, h: 0 })

  const total = payload.slideCount || payload.spec?.slides?.length || 1
  const notes = payload.spec?.slides?.[current - 1]?.notes
  const hasNotes = !!payload.spec?.slides?.some((s) => s.notes)
  const activeTheme = resolveSlideTheme(payload.theme) ?? 'papier'

  useEffect(() => setPayload(data), [data])

  // Hide the global AI button while a deck is on screen.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('contextual-ai-visibility', { detail: true }))
    return () => {
      window.dispatchEvent(new CustomEvent('contextual-ai-visibility', { detail: false }))
    }
  }, [])

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.source !== iframeRef.current?.contentWindow) return
      if (e.data?.type === 'slideChange' && typeof e.data.current === 'number')
        setCurrent(e.data.current)
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [])

  // Largest 16:9 frame that fits the stage area.
  useEffect(() => {
    const area = areaRef.current
    if (!area) return
    const fit = () => {
      const scale = Math.min(area.clientWidth / STAGE_W, area.clientHeight / STAGE_H)
      if (scale > 0) setSize({ w: Math.floor(STAGE_W * scale), h: Math.floor(STAGE_H * scale) })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(area)
    return () => ro.disconnect()
  }, [showNotes])

  const post = (message: Record<string, unknown>) =>
    iframeRef.current?.contentWindow?.postMessage(message, '*')
  const navigate = (dir: number) => post({ type: 'navigate', dir })

  // Arrow keys work even when the focus is outside the frame.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))
        return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') navigate(1)
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') navigate(-1)
      else if (e.key === 'n' || e.key === 'N') setShowNotes((v) => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const changeTheme = async (theme: SlideThemeId) => {
    if (!canvasId || theme === activeTheme || themeSaving) return
    setThemeSaving(true)
    try {
      const res = await fetch('/api/canvas/slides', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: canvasId, theme }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      const slideToRestore = current
      setLoaded(false)
      setPayload((p) => ({
        ...p,
        html: json.html,
        theme: json.theme,
        spec: json.spec,
        version: 2,
        slideCount: json.spec?.slides?.length ?? p.slideCount,
      }))
      // Return to the slide the user was on once the new frame has loaded.
      setTimeout(() => post({ type: 'goTo', index: slideToRestore }), 400)
    } catch {
      toast.error(t('appViews.lab.slidesThemeChangeFailed'))
    } finally {
      setThemeSaving(false)
    }
  }

  const present = (hash = '') => {
    if (canvasId)
      window.open(
        `/api/canvas/slides?id=${encodeURIComponent(canvasId)}${hash}`,
        '_blank',
        'noopener',
      )
    else {
      const url = URL.createObjectURL(new Blob([payload.html], { type: 'text/html' }))
      window.open(url, '_blank', 'noopener')
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    }
  }

  const downloadHtml = () => {
    if (canvasId) {
      // A file download, not a page.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = `/api/canvas/slides?id=${encodeURIComponent(canvasId)}&download=1`
      return
    }
    const url = URL.createObjectURL(new Blob([payload.html], { type: 'text/html' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${name.replace(/[^a-z0-9]/gi, '-').toLowerCase() || 'presentation'}.html`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5_000)
  }

  const btn =
    'flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-xs font-medium text-white/85 transition-colors duration-150 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-50'

  return (
    <div className="absolute inset-0 flex flex-col bg-neutral-900">
      <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/10 px-4 py-2">
        <div className="flex items-center gap-2.5 text-white/80 min-w-0">
          <Presentation className="w-4 h-4 shrink-0 text-white/60" />
          <span className="truncate font-serif text-[15px] text-white/90">{name}</span>
          <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 font-mono text-xs tabular-nums text-white/80">
            {current} / {total}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {canvasId && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className={btn}
                  disabled={themeSaving}
                  title={t('appViews.lab.slidesTheme')}
                  aria-label={t('appViews.lab.slidesTheme')}
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{SLIDE_THEMES[activeTheme].label[lang]}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                {Object.values(SLIDE_THEMES).map((theme) => (
                  <DropdownMenuItem
                    key={theme.id}
                    onSelect={() => changeTheme(theme.id)}
                    className="gap-3 py-2"
                  >
                    <span
                      className="w-9 h-6 rounded border border-border shrink-0 flex items-end p-0.5"
                      style={{ background: theme.bg }}
                      aria-hidden
                    >
                      <span
                        className="w-full h-1.5 rounded-sm"
                        style={{ background: theme.accent }}
                      />
                    </span>
                    <span className="flex flex-col min-w-0">
                      <span className={cn('text-sm', theme.id === activeTheme && 'font-semibold')}>
                        {theme.label[lang]}
                      </span>
                      <span className="text-xs text-muted-foreground truncate">
                        {theme.hint[lang]}
                      </span>
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <button
            className={cn(btn, showNotes && 'bg-white/25 text-white')}
            onClick={() => setShowNotes((v) => !v)}
            title={t('lab.toggleNotes')}
            aria-label={t('lab.notes')}
            aria-pressed={showNotes}
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('lab.notes')}</span>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className={btn} aria-label={t('appViews.lab.slidesExport')}>
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('appViews.lab.slidesExport')}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canvasId && (
                <DropdownMenuItem asChild>
                  <a href={`/api/canvas/slides/pptx?id=${encodeURIComponent(canvasId)}`} download>
                    {t('lab.exportPpt')}
                  </a>
                </DropdownMenuItem>
              )}
              {canvasId && (
                <DropdownMenuItem onSelect={() => present('#print')}>
                  {t('appViews.lab.slidesExportPdf')}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={downloadHtml}>{t('lab.downloadHtml')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            className={cn(
              btn,
              'border-white bg-white text-neutral-900 hover:bg-white/90 hover:text-neutral-900',
            )}
            onClick={() => present()}
          >
            <Play className="w-3.5 h-3.5" />
            {t('appViews.lab.slidesPresent')}
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        <div
          ref={areaRef}
          className="relative flex-1 min-h-0 m-3 sm:m-5 flex items-center justify-center group"
        >
          {!loaded && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3">
              <div className="w-8 h-8 rounded-full border-2 border-white/10 border-t-white/60 animate-spin" />
              <span className="text-xs text-white/65">{t('lab.loadingPresentation')}</span>
            </div>
          )}
          <div
            className="relative overflow-hidden rounded-lg shadow-2xl shadow-black/50 ring-1 ring-white/10"
            style={{ width: size.w, height: size.h }}
          >
            <iframe
              key={payload.html.length + (payload.theme ?? '')}
              ref={iframeRef}
              srcDoc={payload.html}
              className="absolute inset-0 w-full h-full border-0"
              sandbox="allow-scripts"
              title={name}
              onLoad={() => setLoaded(true)}
            />
          </div>
          <button
            onClick={() => navigate(-1)}
            className="absolute start-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/80 opacity-0 transition-opacity duration-150 hover:bg-black/80 hover:text-white focus-visible:opacity-100 group-hover:opacity-100 motion-reduce:transition-none"
            aria-label={t('lab.previousSlide')}
          >
            <ChevronLeft className="size-5 rtl:rotate-180" />
          </button>
          <button
            onClick={() => navigate(1)}
            className="absolute end-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/80 opacity-0 transition-opacity duration-150 hover:bg-black/80 hover:text-white focus-visible:opacity-100 group-hover:opacity-100 motion-reduce:transition-none"
            aria-label={t('lab.nextSlide')}
          >
            <ChevronRight className="size-5 rtl:rotate-180" />
          </button>
        </div>
        {!showNotes && hasNotes && (
          <p className="shrink-0 mx-3 sm:mx-5 mb-3 -mt-1 sm:-mt-2 text-center text-xs text-white/60">
            {t('slides.notesHint')}
          </p>
        )}
        {showNotes && (
          <div className="shrink-0 max-h-44 overflow-y-auto mx-3 sm:mx-5 mb-4 rounded-[14px] border border-white/10 bg-white/5 px-5 py-4">
            <p className="mb-1.5 text-xs font-medium text-white/65">
              {t('appViews.lab.slidesSpeakerNotes')}
            </p>
            <p className="text-sm leading-relaxed text-white/85 whitespace-pre-line">
              {notes || t('appViews.lab.slidesNoNotes')}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
