'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n'
import type { PropertyType } from '@/lib/structured-views/types'
import { PROPERTY_TYPES } from '@/lib/structured-views/types'
import { cn } from '@/lib/utils'

type AddPropertyDialogProps = {
  open: boolean
  onClose: () => void
  onSubmit: (name: string, type: PropertyType, options: string[]) => Promise<void>
}

export function AddPropertyDialog({ open, onClose, onSubmit }: AddPropertyDialogProps) {
  const { t } = useLanguage()
  const [name, setName] = useState('')
  const [type, setType] = useState<PropertyType>('text')
  const [optionsText, setOptionsText] = useState('')
  const [saving, setSaving] = useState(false)

  if (!open) return null

  const needsOptions = type === 'select' || type === 'multiselect'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    const options = needsOptions
      ? optionsText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
      : []
    if (needsOptions && options.length === 0) return
    setSaving(true)
    try {
      await onSubmit(trimmed, type, options)
      setName('')
      setType('text')
      setOptionsText('')
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/30 p-4 dark:bg-black/55">
      <div
        role="dialog"
        aria-modal
        className="w-full max-w-md rounded-xl border border-border bg-popover text-popover-foreground shadow-[0_16px_48px_-12px_rgb(0_0_0/0.18),0_2px_6px_rgb(0_0_0/0.04)] p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-medium tracking-tight">
            {t('structuredViews.addPropertyTitle')}
          </h2>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-foreground/5">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-[12px] leading-relaxed text-muted-foreground rounded-lg bg-foreground/[0.03] px-3 py-2">
            {t('structuredViews.addPropertyHint')}
          </p>
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t('structuredViews.propertyName')}
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              autoFocus
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t('structuredViews.propertyType')}
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {PROPERTY_TYPES.map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => setType(pt)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs transition-colors',
                    type === pt
                      ? 'bg-foreground text-background'
                      : 'bg-muted text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t(`structuredViews.propertyTypes.${pt}`)}
                </button>
              ))}
            </div>
          </div>

          {needsOptions && (
            <div>
              <label className="text-xs font-medium text-muted-foreground">
                {t('structuredViews.selectOptions')}
              </label>
              <textarea
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                placeholder={t('structuredViews.selectOptionsPlaceholder')}
                rows={4}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm resize-none"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('general.cancel')}
            </Button>
            <Button type="submit" disabled={saving || !name.trim()}>
              {t('structuredViews.addProperty')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
