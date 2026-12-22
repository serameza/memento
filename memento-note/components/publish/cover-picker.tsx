'use client'

import { Check, ImageOff, Wand2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import type { NoteImage } from '@/lib/publish/note-images'
import { cn } from '@/lib/utils'

const TILE =
  'relative flex h-14 min-w-[5.25rem] shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-md border px-1.5 text-[11px] leading-none outline-none transition-[border-color,box-shadow] focus-visible:ring-2 focus-visible:ring-ring/60'

export function CoverPicker({
  images,
  value,
  onChange,
  disabled,
}: {
  images: NoteImage[]
  value: string
  onChange: (cover: string) => void
  disabled?: boolean
}) {
  const { t } = useLanguage()
  const choice = (selected: boolean) =>
    selected
      ? 'border-foreground/70 shadow-[0_0_0_1px_var(--color-foreground)]'
      : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground'

  return (
    <div>
      <div
        role="radiogroup"
        aria-label={t('publishDialog.coverTitle')}
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          role="radio"
          aria-checked={value === 'auto'}
          disabled={disabled}
          onClick={() => onChange('auto')}
          title={t('publishDialog.coverAutoHint')}
          className={cn(TILE, choice(value === 'auto'))}
        >
          <Wand2 className="size-4" aria-hidden />
          <span>{t('publishDialog.coverAuto')}</span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={value === 'none'}
          disabled={disabled}
          onClick={() => onChange('none')}
          className={cn(TILE, choice(value === 'none'))}
        >
          <ImageOff className="size-4" aria-hidden />
          <span>{t('publishDialog.coverNone')}</span>
        </button>
        {images.map((image, index) => {
          const selected = value === image.src
          return (
            <button
              key={image.src}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(image.src)}
              title={image.alt || t('publishDialog.coverImageN', { n: index + 1 })}
              aria-label={image.alt || t('publishDialog.coverImageN', { n: index + 1 })}
              className={cn(TILE, 'bg-muted p-0', choice(selected))}
            >
              <img
                src={image.src}
                alt=""
                loading="lazy"
                className="h-full w-[5.25rem] object-cover"
              />
              {selected && (
                <span className="absolute end-1 top-1 flex size-4 items-center justify-center rounded-full bg-foreground text-background">
                  <Check className="size-2.5" aria-hidden />
                </span>
              )}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
        {images.length === 0
          ? t('publishDialog.coverNoImages')
          : value === 'auto'
            ? t('publishDialog.coverAutoHint')
            : value === 'none'
              ? t('publishDialog.coverNoneHint')
              : t('publishDialog.coverPickedHint')}
      </p>
    </div>
  )
}
