'use client'

import { useState, useCallback, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { GraduationCap, Loader2, Sparkles, X } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

type FlashcardStyle = 'qa' | 'cloze' | 'concept'

interface PreviewCard {
  front: string
  back: string
  type: FlashcardStyle
}

interface FlashcardGenerateDialogProps {
  open: boolean
  onClose: () => void
  noteId: string
  noteTitle: string
  onSaved?: (deckId: string) => void
}

export function FlashcardGenerateDialog({
  open,
  onClose,
  noteId,
  noteTitle,
  onSaved,
}: FlashcardGenerateDialogProps) {
  const { t } = useLanguage()
  const { requestAiConsent } = useAiConsent()
  const [count, setCount] = useState(10)
  const [style, setStyle] = useState<FlashcardStyle>('qa')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [cards, setCards] = useState<PreviewCard[] | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const handleGenerate = useCallback(async () => {
    if (!(await requestAiConsent())) return
    setLoading(true)
    try {
      const res = await fetch('/api/flashcards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId, count, style }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.errorKey ? t(data.errorKey) : data.error || t('flashcards.generateFailed'))
        return
      }
      setCards(data.cards || [])
    } catch {
      toast.error(t('flashcards.generateFailed'))
    } finally {
      setLoading(false)
    }
  }, [count, noteId, requestAiConsent, style, t])

  const handleSave = useCallback(async () => {
    if (!cards?.length) return
    setSaving(true)
    try {
      const res = await fetch('/api/flashcards/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId, cards }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(
          (data.errorKey ? t(data.errorKey) : null) || data.error || t('flashcards.saveFailed'),
        )
        return
      }
      toast.success(t('flashcards.savedCount', { count: data.savedCount }))
      onSaved?.(data.deckId)
      onClose()
      setCards(null)
    } catch {
      toast.error(t('flashcards.saveFailed'))
    } finally {
      setSaving(false)
    }
  }, [cards, noteId, onClose, onSaved, t])

  const updateCard = (index: number, field: 'front' | 'back', value: string) => {
    setCards((prev) => {
      if (!prev) return prev
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }

  if (!open || !mounted) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/30 p-4 sm:items-center sm:p-6 dark:bg-black/55"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="flashcard-generate-title"
        className="my-auto flex max-h-[min(90dvh,calc(100dvh-2rem))] w-full max-w-lg shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-[0_16px_48px_-12px_rgb(0_0_0/0.18),0_2px_6px_rgb(0_0_0/0.04)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <GraduationCap
              size={16}
              className="mt-0.5 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <div className="min-w-0">
              <h2
                id="flashcard-generate-title"
                className="text-base font-semibold leading-snug tracking-[-0.01em] text-foreground"
              >
                {t('flashcards.generateTitle')}
              </h2>
              <p className="mt-0.5 max-w-[320px] truncate text-[13px] text-muted-foreground">
                {noteTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('general.cancel')}
            title={t('general.cancel')}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X size={16} />
          </button>
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-3">
          {!cards ? (
            <>
              <div>
                <label className="mb-2 flex items-center justify-between text-[13px] font-medium text-foreground">
                  {t('flashcards.cardCount')}
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {count}
                  </span>
                </label>
                <input
                  type="range"
                  min={5}
                  max={20}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  aria-label={t('flashcards.cardCount')}
                  className="w-full accent-primary"
                />
              </div>
              <div>
                <p className="mb-2 text-[13px] font-medium text-foreground">
                  {t('flashcards.styleLabel')}
                </p>
                <div
                  className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-muted p-0.5"
                  role="radiogroup"
                  aria-label={t('flashcards.styleLabel')}
                >
                  {(['qa', 'cloze', 'concept'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={style === s}
                      onClick={() => setStyle(s)}
                      className={cn(
                        'inline-flex h-7 items-center rounded-md px-2.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        style === s
                          ? 'bg-background text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {t(`flashcards.style.${s}`)}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div>
              <p className="mb-1 text-[13px] text-muted-foreground">
                {t('flashcards.previewHint')}
              </p>
              <div className="divide-y divide-border">
                {cards.map((card, i) => (
                  <div key={i} className="space-y-1 py-3">
                    <input
                      value={card.front}
                      onChange={(e) => updateCard(i, 'front', e.target.value)}
                      aria-label={t('flashcards.front')}
                      className="w-full rounded-sm bg-transparent text-[13px] font-medium text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                      placeholder={t('flashcards.frontPlaceholder')}
                    />
                    <textarea
                      value={card.back}
                      onChange={(e) => updateCard(i, 'back', e.target.value)}
                      rows={2}
                      aria-label={t('flashcards.back')}
                      className="w-full resize-none rounded-sm bg-transparent text-[13px] text-muted-foreground outline-none placeholder:text-faint-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                      placeholder={t('flashcards.backPlaceholder')}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-md px-3 text-[13px] font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('general.cancel')}
          </button>
          {!cards ? (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ai px-3 text-[13px] font-medium text-ai-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              {loading ? (
                <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />
              ) : (
                <Sparkles size={14} />
              )}
              {t('flashcards.generateAction')}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              {saving && <Loader2 size={14} className="animate-spin motion-reduce:animate-none" />}
              {t('flashcards.confirmSave')}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
