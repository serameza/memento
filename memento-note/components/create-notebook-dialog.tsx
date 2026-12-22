'use client'

import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Check } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { useNotebooks } from '@/context/notebooks-context'
import { Button } from '@/components/ui/button'
import { GeneratedCover, NotebookTile } from '@/components/generated-cover'
import { NOTEBOOK_HUES, getNotebookHue } from '@/lib/theme/notebook-colors'
import {
  WIZARD_CARD_SHADOW,
  wizardFieldClass,
  wizardLabelClass,
} from '@/components/wizard/wizard-shell'
import { cn } from '@/lib/utils'

interface CreateNotebookDialogProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  parentNotebookId?: string | null
}

export function CreateNotebookDialog({
  open,
  onOpenChange,
  parentNotebookId,
}: CreateNotebookDialogProps) {
  const { t } = useLanguage()
  const { createNotebookOptimistic, notebooks } = useNotebooks()
  const [name, setName] = useState('')
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null)
  const [hueKey, setHueKey] = useState<string>(NOTEBOOK_HUES[0].key)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const rootNotebooks = notebooks.filter((nb) => !nb.parentId && !nb.trashedAt)

  /** Default hue: the parent's for a sub-notebook, otherwise the first hue no root notebook uses yet. */
  const defaultHueKey = useMemo(() => {
    const parent = parentNotebookId ? notebooks.find((nb) => nb.id === parentNotebookId) : undefined
    if (parent) return getNotebookHue(parent).key
    const used = new Set(rootNotebooks.map((nb) => getNotebookHue(nb).key))
    return (
      NOTEBOOK_HUES.find((h) => !used.has(h.key)) ??
      NOTEBOOK_HUES[rootNotebooks.length % NOTEBOOK_HUES.length]
    ).key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, parentNotebookId, notebooks])

  useEffect(() => {
    if (open) {
      setSelectedParentId(parentNotebookId ?? null)
      setName('')
      setHueKey(defaultHueKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, parentNotebookId])

  const hue = NOTEBOOK_HUES.find((h) => h.key === hueKey) ?? NOTEBOOK_HUES[0]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setIsSubmitting(true)
    try {
      await createNotebookOptimistic({
        name: name.trim(),
        icon: 'folder',
        // Palette key (lib/theme/notebook-colors.ts): the notebook keeps this hue everywhere.
        color: hue.key,
        parentId: selectedParentId,
      })
      setName('')
      onOpenChange?.(false)
    } catch (err) {
      console.error('Failed to create notebook:', err)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleClose = () => {
    setName('')
    setSelectedParentId(null)
    onOpenChange?.(false)
  }

  const isSubNotebook = !!parentNotebookId
  const parentName = parentNotebookId
    ? notebooks.find((nb) => nb.id === parentNotebookId)?.name || ''
    : ''

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[300] flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={handleClose}
            className="absolute inset-0 bg-black/35 dark:bg-black/60"
          />

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-notebook-title"
            className={cn(
              'relative w-full overflow-hidden rounded-t-[20px] border border-border bg-card sm:max-w-md sm:rounded-[20px]',
              WIZARD_CARD_SHADOW,
            )}
          >
            {/* Preview: cover and tile in the chosen hue */}
            <div className="h-[96px] overflow-hidden bg-surface-subtle">
              <GeneratedCover seed={`new-notebook:${hue.key}`} hue={hue} />
            </div>
            <div className="px-6 pb-6 sm:px-7 sm:pb-7">
              <NotebookTile
                name={name || (isSubNotebook ? parentName : '') || '·'}
                hue={hue}
                size={56}
                className="relative -mt-7 border-4 border-card"
              />
              <h3
                id="create-notebook-title"
                className="mt-3 font-serif text-[28px] font-normal leading-[1.1] tracking-[-0.02em] text-foreground sm:text-[32px]"
              >
                {isSubNotebook ? t('notebook.createSubNotebook') : t('notebook.createNew')}
              </h3>
              <p className="mt-1.5 text-[13px] text-muted-foreground" dir="auto">
                {isSubNotebook && parentNotebookId
                  ? `${t('notebook.under')} ${parentName}`
                  : t('notebook.createDescription')}
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                <div>
                  <label htmlFor="create-notebook-name" className={wizardLabelClass}>
                    {t('notebook.name')}
                  </label>
                  <input
                    id="create-notebook-name"
                    autoFocus
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('notebook.namePlaceholder')}
                    dir="auto"
                    className={cn(wizardFieldClass, 'h-12 font-serif text-[18px]')}
                  />
                </div>

                {/* Notebook colour: dot, tile, covers */}
                <div>
                  <span id="create-notebook-hue" className={wizardLabelClass}>
                    {t('appViews.wizards.notebookColor')}
                  </span>
                  <div
                    role="radiogroup"
                    aria-labelledby="create-notebook-hue"
                    className="flex flex-wrap gap-2"
                  >
                    {NOTEBOOK_HUES.map((h) => {
                      const active = h.key === hue.key
                      const label = t(`appViews.wizards.hues.${h.key}`)
                      return (
                        <button
                          key={h.key}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={label}
                          title={label}
                          onClick={() => setHueKey(h.key)}
                          className={cn(
                            'flex size-8 items-center justify-center rounded-[9px] text-white transition-[box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card motion-reduce:transition-none',
                            active
                              ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card'
                              : 'hover:scale-105',
                          )}
                          style={{ background: h.solid }}
                        >
                          {active && <Check className="size-4" strokeWidth={2.5} aria-hidden />}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {!isSubNotebook && rootNotebooks.length > 0 && (
                  <div>
                    <label htmlFor="create-notebook-parent" className={wizardLabelClass}>
                      {t('notebook.parentNotebook')}
                    </label>
                    <select
                      id="create-notebook-parent"
                      value={selectedParentId || ''}
                      onChange={(e) => setSelectedParentId(e.target.value || null)}
                      className={cn(wizardFieldClass, 'cursor-pointer')}
                    >
                      <option value="">{t('notebook.noParent')}</option>
                      {rootNotebooks.map((nb) => (
                        <option key={nb.id} value={nb.id}>
                          {nb.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleClose}
                    className="h-[38px] rounded-full px-4 text-muted-foreground"
                  >
                    {t('notebook.cancel')}
                  </Button>
                  <Button
                    type="submit"
                    variant="ink"
                    disabled={!name.trim() || isSubmitting}
                    className="h-[38px] px-5"
                  >
                    {isSubmitting ? t('notebook.creating') : t('notebook.create')}
                  </Button>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
