'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Monitor, Smartphone } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'

type PreviewDevice = 'desktop' | 'mobile'

const LOGICAL_WIDTH: Record<PreviewDevice, number> = { desktop: 1120, mobile: 390 }

/**
 * Live preview: the owner-only preview route in an iframe, laid out at a real desktop or phone width and
 * scaled down to fit the pane. `src` already carries the (debounced) settings.
 */
export function PreviewPane({ src, className }: { src: string; className?: string }) {
  const { t } = useLanguage()
  const stageRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  // narrow screens (the Preview tab) start on the phone width: that is what fits
  const [device, setDevice] = useState<PreviewDevice>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024 ? 'mobile' : 'desktop',
  )
  const [loadedKey, setLoadedKey] = useState<string | null>(null)

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const padding = device === 'desktop' ? 0 : 20
  const logicalW = LOGICAL_WIDTH[device]
  const availW = Math.max(0, size.w - padding * 2)
  const availH = Math.max(0, size.h - padding * 2)
  const scale = availW > 0 ? Math.min(1, availW / logicalW) : 1
  const logicalH = scale > 0 ? availH / scale : 0
  const key = `${device}|${src}`
  const loading = loadedKey !== key

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2">
        <span className="text-xs font-medium text-muted-foreground">
          {t('publishDialog.previewTitle')}
        </span>
        <div
          role="radiogroup"
          aria-label={t('publishDialog.previewDevice')}
          className="inline-flex rounded-md border border-border bg-background p-0.5"
        >
          {(['desktop', 'mobile'] as const).map((d) => {
            const Icon = d === 'desktop' ? Monitor : Smartphone
            const selected = device === d
            return (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setDevice(d)}
                className={cn(
                  'inline-flex h-6 items-center gap-1.5 rounded px-2 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60',
                  selected
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                {t(
                  d === 'desktop' ? 'publishDialog.previewDesktop' : 'publishDialog.previewMobile',
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div ref={stageRef} className="relative min-h-0 flex-1 overflow-hidden bg-muted/50">
        {size.w > 0 && (
          <div
            className={cn(
              'absolute overflow-hidden bg-background',
              device === 'mobile' &&
                'rounded-[1.75rem] border border-border shadow-[0_8px_30px_-8px_rgb(0_0_0/0.25)]',
            )}
            style={{
              width: logicalW * scale,
              height: logicalH * scale,
              insetInlineStart: Math.max(0, (size.w - logicalW * scale) / 2),
              top: padding,
            }}
          >
            <iframe
              key={device}
              title={t('publishDialog.previewTitle')}
              src={src}
              onLoad={() => setLoadedKey(key)}
              className="origin-top-left border-0 bg-background"
              style={{ width: logicalW, height: logicalH, transform: `scale(${scale})` }}
            />
          </div>
        )}
        {loading && (
          <div
            className="pointer-events-none absolute end-3 top-3 flex items-center gap-1.5 rounded-full border border-border bg-background/90 px-2.5 py-1 text-[11px] text-muted-foreground shadow-sm backdrop-blur"
            role="status"
          >
            <Loader2 className="size-3 animate-spin" aria-hidden />
            {t('publishDialog.previewLoading')}
          </div>
        )}
      </div>
    </div>
  )
}
