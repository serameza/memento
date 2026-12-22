'use client'

/**
 * Cover band of the full-page editor: 200 px, 16 px radius,
 * right under the header.
 * - Shown only when the note has an **explicit** cover (never promoted from the body).
 * - Without a cover nothing is drawn: "Add a cover" (overflow menu or the
 *   hover zone above the title) opens the picker of the note's own images.
 * - The cover can be removed without deleting the images of the content.
 */

import { Check, Images, X } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'

interface NoteCoverHeroProps {
  /** Explicit cover URL (note.images[0]); null = no cover. */
  coverUrl: string | null
  /** Candidates (content images + gallery) for the picker. */
  candidates: string[]
  readOnly?: boolean
  title?: string
  onSetCover: (url: string) => void
  onClearCover: () => void
  /** The picker is controlled by the editor (header menu, hover zone, cover actions). */
  pickerOpen: boolean
  onPickerOpenChange: (open: boolean) => void
}

export function uniqueCoverCandidates(candidates: string[]): string[] {
  return Array.from(new Set(candidates.filter(Boolean)))
}

export function NoteCoverHero({
  coverUrl,
  candidates,
  readOnly,
  title,
  onSetCover,
  onClearCover,
  pickerOpen,
  onPickerOpenChange,
}: NoteCoverHeroProps) {
  const { t } = useLanguage()
  const uniqueCandidates = uniqueCoverCandidates(candidates)
  const showPicker = pickerOpen && !readOnly && uniqueCandidates.length > 0

  if (!coverUrl && !showPicker) return null

  const picker = showPicker ? (
    <CoverPicker
      candidates={uniqueCandidates}
      selected={coverUrl}
      onSelect={(url) => {
        onSetCover(url)
        onPickerOpenChange(false)
      }}
      onClose={() => onPickerOpenChange(false)}
      t={t}
    />
  ) : null

  if (!coverUrl) return picker

  return (
    <div className="space-y-2">
      <div className="group/cover relative h-[160px] w-full overflow-hidden rounded-2xl bg-muted sm:h-[200px]">
        <img src={coverUrl} alt={title || ''} className="h-full w-full object-cover" />

        {!readOnly && (
          <div className="absolute end-3 top-3 flex items-center gap-1.5 opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover/cover:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100">
            {uniqueCandidates.length > 1 && (
              <button
                type="button"
                onClick={() => onPickerOpenChange(!pickerOpen)}
                aria-expanded={pickerOpen}
                className="inline-flex h-7 items-center gap-1.5 rounded-full bg-background/90 px-3 text-xs font-medium text-foreground shadow-warm backdrop-blur-sm transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Images className="size-3.5" aria-hidden />
                {t('notes.coverChange')}
              </button>
            )}
            <button
              type="button"
              onClick={onClearCover}
              className="inline-flex size-7 items-center justify-center rounded-full bg-background/90 text-foreground shadow-warm backdrop-blur-sm transition-colors hover:bg-background hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={t('notes.coverRemove')}
              aria-label={t('notes.coverRemove')}
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}
      </div>
      {picker}
    </div>
  )
}

function CoverPicker({
  candidates,
  selected,
  onSelect,
  onClose,
  t,
}: {
  candidates: string[]
  selected: string | null
  onSelect: (url: string) => void
  onClose: () => void
  t: (key: string) => string
}) {
  return (
    <div className="w-full rounded-2xl bg-surface-subtle p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{t('notes.coverPickLabel')}</p>
        <button
          type="button"
          onClick={onClose}
          className="rounded-sm text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('notes.close')}
        </button>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {candidates.map((url) => {
          const isSelected = selected === url
          return (
            <button
              key={url}
              type="button"
              onClick={() => onSelect(url)}
              aria-pressed={isSelected}
              className={cn(
                'relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isSelected ? 'border-foreground' : 'border-transparent hover:border-border',
              )}
            >
              <img src={url} alt="" className="h-full w-full object-cover" />
              {isSelected && (
                <span className="absolute end-1 top-1 flex size-5 items-center justify-center rounded-full bg-foreground text-background">
                  <Check className="size-3" aria-hidden />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
