'use client'

import dynamic from 'next/dynamic'
import { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Download, Presentation } from 'lucide-react'
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import type { AppState, BinaryFiles } from '@excalidraw/excalidraw/types'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import '@excalidraw/excalidraw/index.css'
import { loadExcalidraw } from '@/lib/client/load-excalidraw'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { SlidesViewer, type SlidesPayload } from './slides-viewer'

const Excalidraw = dynamic(async () => (await loadExcalidraw()).Excalidraw, {
  ssr: false,
})

interface CanvasBoardProps {
  initialData?: string
  canvasId?: string
  name: string
}

type PptxPayload = {
  type: string
  filename: string
  base64: string
  slideCount?: number
  theme?: string
}

function parseCanvasScene(initialData?: string): {
  slides: SlidesPayload | null
  pptx: PptxPayload | null
  elements: readonly ExcalidrawElement[]
  files: BinaryFiles
} {
  if (!initialData) {
    return { slides: null, pptx: null, elements: [], files: {} }
  }
  try {
    const parsed = JSON.parse(initialData)
    if (parsed && parsed.type === 'slides' && parsed.html) {
      return { slides: parsed as SlidesPayload, pptx: null, elements: [], files: {} }
    }
    if (parsed && parsed.type === 'pptx' && parsed.base64) {
      return { slides: null, pptx: parsed as PptxPayload, elements: [], files: {} }
    }
    if (parsed && Array.isArray(parsed)) {
      return { slides: null, pptx: null, elements: parsed as ExcalidrawElement[], files: {} }
    }
    if (parsed && parsed.elements) {
      const files: BinaryFiles =
        parsed.files && typeof parsed.files === 'object' ? parsed.files : {}
      return {
        slides: null,
        pptx: null,
        elements: parsed.elements as readonly ExcalidrawElement[],
        files,
      }
    }
  } catch (e) {
    console.error('[CanvasBoard] Failed to parse canvas data:', e)
  }
  return { slides: null, pptx: null, elements: [], files: {} }
}

function PptxViewer({ data, name }: { data: PptxPayload; name: string }) {
  const { t } = useLanguage()
  const handleDownload = () => {
    try {
      const byteCharacters = atob(data.base64)
      const byteNumbers = new Array(byteCharacters.length)
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i)
      }
      const byteArray = new Uint8Array(byteNumbers)
      const blob = new Blob([byteArray], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = data.filename || `${name}.pptx`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (e) {
      console.error('[PptxViewer] Download failed:', e)
      toast.error(t('lab.downloadFailed'))
    }
  }

  return (
    <div className="absolute inset-0 flex h-full w-full flex-col items-center justify-center bg-surface-subtle px-6">
      <div className="flex max-w-md flex-col items-center rounded-[18px] border border-border bg-card px-8 py-9 text-center shadow-warm">
        <Presentation className="size-5 text-muted-foreground" aria-hidden />
        <h2 className="mt-3 font-serif text-[30px] font-normal leading-[1.15] tracking-[-0.02em] text-foreground">
          {name}
        </h2>
        <p className="mt-2 font-mono text-xs text-muted-foreground">
          {t('appViews.lab.pptxFile')}
          {data.slideCount ? (
            <span className="tabular-nums">
              {' '}
              · {t('appViews.lab.slideCount', { count: data.slideCount })}
            </span>
          ) : null}
          {data.theme ? ` · ${data.theme}` : ''}
        </p>
        <Button variant="ink" onClick={handleDownload} className="mt-6 h-9 px-4">
          <Download className="size-4" />
          {t('lab.exportPpt')}
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">{t('appViews.lab.pptxHint')}</p>
      </div>
    </div>
  )
}

export function CanvasBoard({ initialData, canvasId, name }: CanvasBoardProps) {
  const { t } = useLanguage()
  const [isDarkMode, setIsDarkMode] = useState(false)
  const [localId, setLocalId] = useState<string | null>(canvasId || null)
  const router = useRouter()
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const excalidrawAPIRef = useRef<ExcalidrawImperativeAPI | null>(null)
  const filesRef = useRef<BinaryFiles>({})

  const scene = useMemo(() => parseCanvasScene(initialData), [canvasId, initialData])

  useEffect(() => {
    filesRef.current = scene.files
  }, [scene])

  // Fit the whole diagram in view once Excalidraw is mounted (generated diagrams can be wider
  // than the screen; initialData.scrollToContent centres without zooming out).
  useEffect(() => {
    if (!scene.elements.length || scene.slides || scene.pptx) return
    const timer = setTimeout(() => {
      excalidrawAPIRef.current?.scrollToContent(undefined, {
        fitToViewport: true,
        viewportZoomFactor: 0.9,
      })
    }, 600)
    return () => clearTimeout(timer)
  }, [scene])

  useEffect(() => {
    const checkDarkMode = () => {
      const isDark = document.documentElement.classList.contains('dark')
      setIsDarkMode(isDark)
    }

    checkDarkMode()

    const observer = new MutationObserver(checkDarkMode)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

    return () => observer.disconnect()
  }, [])

  const handleChange = (
    excalidrawElements: readonly ExcalidrawElement[],
    _appState: AppState,
    files: BinaryFiles,
  ) => {
    if (files) filesRef.current = files

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)

    saveTimeoutRef.current = setTimeout(async () => {
      try {
        const snapshot = JSON.stringify({ elements: excalidrawElements, files: filesRef.current })
        const res = await fetch('/api/canvas', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: localId || null, name, data: snapshot }),
        })
        const data = await res.json()

        if (data.success && data.canvas?.id) {
          if (!localId) {
            setLocalId(data.canvas.id)
            router.replace(`/lab?id=${data.canvas.id}`, { scroll: false })
          }
        } else {
          throw new Error(data.error || 'Failed to save')
        }
      } catch (e) {
        console.error('[CanvasBoard] Save failure:', e)
        toast.error(t('notes.saveFailed'), { id: 'canvas-save' })
      }
    }, 2000)
  }

  if (scene.slides) {
    return <SlidesViewer data={scene.slides} name={name} canvasId={localId} />
  }

  if (scene.pptx) {
    return <PptxViewer data={scene.pptx} name={name} />
  }

  const excalKey = localId ? `excal-${localId}` : 'excal-new'

  return (
    <div className="absolute inset-0 h-full w-full bg-background" dir="ltr">
      <Excalidraw
        key={excalKey}
        excalidrawAPI={(api) => {
          excalidrawAPIRef.current = api
        }}
        // Frame the whole diagram on open (generated ones can be wider than the screen).
        initialData={{
          elements: scene.elements,
          files: scene.files,
          scrollToContent: scene.elements.length > 0,
        }}
        theme={isDarkMode ? 'dark' : 'light'}
        onChange={handleChange}
        UIOptions={{
          canvasActions: {
            loadScene: true,
            saveToActiveFile: false,
            clearCanvas: true,
          },
        }}
        validateEmbeddable={false}
      />
    </div>
  )
}
