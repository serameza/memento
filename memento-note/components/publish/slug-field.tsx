'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { AlertTriangle, Check, Loader2, X } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { SLUG_MAX, normalizeSlugInput, validateSlug } from '@/lib/publish/slug'
import { cn } from '@/lib/utils'

export type SlugStatus =
  'idle' | 'checking' | 'available' | 'taken' | 'invalid' | 'reserved' | 'tooShort' | 'error'

/** The address is usable (or is the one the page already has). */
export function slugIsUsable(status: SlugStatus): boolean {
  return status === 'available'
}

const MESSAGE_KEY: Partial<Record<SlugStatus, string>> = {
  taken: 'publish.slugTaken',
  invalid: 'publish.slugInvalid',
  reserved: 'publish.slugReserved',
  tooShort: 'publishDialog.slugTooShort',
  error: 'publishDialog.slugCheckFailed',
}

/**
 * Editable address of the page with a live availability check (debounced). `currentSlug` is the address
 * the page already has: it counts as available, but changing it warns that the old link will stop working.
 */
export function SlugField({
  noteId,
  checkUrl,
  pathPrefix = '/p/',
  value,
  onChange,
  onStatusChange,
  currentSlug,
  isPublished,
  disabled,
}: {
  /** Address of a note (/p/…): availability is asked to the note publish API. */
  noteId?: string
  /** Other kinds of page (a notebook site, /c/…): the URL that answers { available, reason? } for a slug. */
  checkUrl?: (slug: string) => string
  pathPrefix?: string
  value: string
  onChange: (slug: string) => void
  onStatusChange: (status: SlugStatus) => void
  currentSlug: string | null
  isPublished: boolean
  disabled?: boolean
}) {
  const { t } = useLanguage()
  const inputId = useId()
  const [status, setStatus] = useState<SlugStatus>('idle')
  const onStatusRef = useRef(onStatusChange)
  onStatusRef.current = onStatusChange
  const checkUrlRef = useRef(checkUrl)
  checkUrlRef.current = checkUrl
  const host = typeof window !== 'undefined' ? window.location.host : ''

  useEffect(() => {
    let cancelled = false
    const set = (next: SlugStatus) => {
      if (cancelled) return
      setStatus(next)
      onStatusRef.current(next)
    }

    const checked = validateSlug(value)
    if (!checked.ok) {
      set(
        checked.reason === 'tooShort'
          ? 'tooShort'
          : checked.reason === 'reserved'
            ? 'reserved'
            : checked.reason === 'empty'
              ? 'idle'
              : 'invalid',
      )
      return () => {
        cancelled = true
      }
    }
    if (isPublished && currentSlug && checked.slug === currentSlug) {
      set('available')
      return () => {
        cancelled = true
      }
    }
    set('checking')
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const url = checkUrlRef.current
          ? checkUrlRef.current(checked.slug)
          : `/api/notes/publish?noteId=${encodeURIComponent(noteId ?? '')}&checkSlug=${encodeURIComponent(checked.slug)}`
        const res = await fetch(url, { signal: controller.signal })
        if (!res.ok) return set('error')
        const data = await res.json()
        set(
          data.available
            ? 'available'
            : data.reason === 'reserved'
              ? 'reserved'
              : data.reason === 'taken'
                ? 'taken'
                : 'invalid',
        )
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') set('error')
      }
    }, 350)
    return () => {
      cancelled = true
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [value, noteId, currentSlug, isPublished])

  const changed = isPublished && Boolean(currentSlug) && value !== currentSlug
  const message = MESSAGE_KEY[status]

  return (
    <div>
      <div
        dir="ltr"
        className={cn(
          'flex h-9 items-center overflow-hidden rounded-md border bg-transparent transition-[border-color,box-shadow] focus-within:ring-[3px] focus-within:ring-ring/20',
          status === 'taken' ||
            status === 'invalid' ||
            status === 'reserved' ||
            status === 'tooShort'
            ? 'border-destructive focus-within:border-destructive'
            : 'border-input focus-within:border-ring',
        )}
      >
        <label
          htmlFor={inputId}
          className="flex h-full shrink-0 items-center border-e border-border bg-muted/50 px-2.5 text-xs text-muted-foreground"
        >
          {host}
          {pathPrefix}
        </label>
        <input
          id={inputId}
          value={value}
          disabled={disabled}
          maxLength={SLUG_MAX}
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          onChange={(e) => onChange(normalizeSlugInput(e.target.value))}
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 font-mono text-[13px] outline-none disabled:opacity-60"
          aria-describedby={`${inputId}-status`}
          aria-invalid={
            status === 'taken' ||
            status === 'invalid' ||
            status === 'reserved' ||
            status === 'tooShort'
          }
        />
        <span className="flex w-8 shrink-0 items-center justify-center" aria-hidden>
          {status === 'checking' && (
            <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
          )}
          {status === 'available' && <Check className="size-3.5 text-success" />}
          {(status === 'taken' ||
            status === 'invalid' ||
            status === 'reserved' ||
            status === 'tooShort') && <X className="size-3.5 text-destructive" />}
        </span>
      </div>
      <div
        id={`${inputId}-status`}
        className="mt-1.5 min-h-4 text-[11px] leading-snug"
        aria-live="polite"
      >
        {message ? (
          <span className="text-destructive">{t(message)}</span>
        ) : status === 'available' && !changed ? (
          <span className="text-muted-foreground">
            {isPublished && currentSlug === value
              ? t('publishDialog.slugCurrent')
              : t('publishDialog.slugAvailable')}
          </span>
        ) : status === 'available' ? (
          <span className="text-muted-foreground">{t('publishDialog.slugAvailable')}</span>
        ) : status === 'checking' ? (
          <span className="text-muted-foreground">{t('publishDialog.slugChecking')}</span>
        ) : null}
      </div>
      {changed && (
        <p className="mt-1.5 flex items-start gap-1.5 rounded-md bg-warning/10 px-2.5 py-1.5 text-[11px] leading-snug text-foreground">
          <AlertTriangle className="mt-px size-3.5 shrink-0 text-warning" aria-hidden />
          <span>{t('publishDialog.slugChangeWarning')}</span>
        </p>
      )}
    </div>
  )
}
