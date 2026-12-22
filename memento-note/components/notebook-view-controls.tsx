'use client'

import { useEffect, useState } from 'react'
import { Check, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/* ──────────────────────────────────────────────
   "View" sheet (phone): views, density, sort order in one place
   ────────────────────────────────────────────── */

type SheetOption<V extends string> = { value: V; label: string; icon?: LucideIcon }

function SheetRadioGroup<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: SheetOption<V>[]
  value: V
  onChange: (value: V) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="py-2">
      <p className="px-1 pb-1 text-xs font-medium text-muted-foreground">{label}</p>
      {options.map(({ value: v, label: optionLabel, icon: Icon }) => {
        const active = v === value
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(v)}
            className={cn(
              'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-start text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
              active ? 'bg-accent font-medium text-foreground' : 'text-body-ink hover:bg-accent',
            )}
          >
            {Icon && <Icon size={16} aria-hidden className="shrink-0 text-muted-foreground" />}
            <span className="min-w-0 flex-1">{optionLabel}</span>
            {active && <Check size={16} aria-hidden className="shrink-0 text-foreground" />}
          </button>
        )
      })}
    </div>
  )
}

export function NotebookViewSheet<
  View extends string,
  Sort extends string,
  Density extends string,
>({
  open,
  onOpenChange,
  views,
  view,
  onViewChange,
  densities,
  density,
  onDensityChange,
  sorts,
  sort,
  onSortChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  views: SheetOption<View>[]
  view: View
  onViewChange: (view: View) => void
  /** Only for the list view. */
  densities?: SheetOption<Density>[]
  density?: Density
  onDensityChange?: (density: Density) => void
  sorts: SheetOption<Sort>[]
  sort: Sort
  onSortChange: (sort: Sort) => void
}) {
  const { t } = useLanguage()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-auto bottom-0 left-0 max-h-[85dvh] max-w-full translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-b-none rounded-t-2xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5 sm:max-w-full data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100">
        <DialogHeader className="pe-10 text-start">
          <DialogTitle className="font-serif text-xl font-normal">
            {t('notebookView.viewButton')}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t('notebookView.viewSheetDescription')}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 divide-y divide-border">
          <SheetRadioGroup
            label={t('notebookView.views')}
            options={views}
            value={view}
            onChange={(v) => {
              onViewChange(v)
              onOpenChange(false)
            }}
          />
          {densities && density && onDensityChange && (
            <SheetRadioGroup
              label={t('notebookView.density')}
              options={densities}
              value={density}
              onChange={onDensityChange}
            />
          )}
          <SheetRadioGroup
            label={t('sidebar.sortOrder')}
            options={sorts}
            value={sort}
            onChange={(s) => {
              onSortChange(s)
              onOpenChange(false)
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ──────────────────────────────────────────────
   Notebook actions shared with the sidebar menu: rename, move to trash
   ────────────────────────────────────────────── */

export function NotebookRenameDialog({
  open,
  onOpenChange,
  currentName,
  onRename,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentName: string
  onRename: (name: string) => Promise<void>
}) {
  const { t } = useLanguage()
  const [value, setValue] = useState(currentName)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setValue(currentName)
  }, [open, currentName])

  const submit = async () => {
    const name = value.trim()
    if (!name || busy) return
    if (name === currentName) {
      onOpenChange(false)
      return
    }
    setBusy(true)
    try {
      await onRename(name)
      onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
          className="grid gap-4"
        >
          <DialogHeader className="pe-8 text-start">
            <DialogTitle>{t('notebook.rename')}</DialogTitle>
            <DialogDescription className="sr-only">{t('notebook.name')}</DialogDescription>
          </DialogHeader>
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={t('notebook.name')}
            placeholder={t('notebook.namePlaceholder')}
            dir="auto"
            className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none placeholder:text-faint-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-9"
          />
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={busy}
              className="max-md:min-h-11"
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant="ink"
              disabled={busy || !value.trim()}
              className="max-md:min-h-11"
            >
              {busy ? '…' : t('notebook.confirmRename')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function NotebookTrashDialog({
  open,
  onOpenChange,
  hasSubNotebooks,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  hasSubNotebooks: boolean
  onConfirm: () => Promise<void>
}) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const confirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
      onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader className="pe-8 text-start">
          <DialogTitle>{t('notebook.trashTitle')}</DialogTitle>
          <DialogDescription>{t('notebook.trashConfirm')}</DialogDescription>
        </DialogHeader>
        {hasSubNotebooks && (
          <p className="rounded-md border border-warning/20 bg-warning/10 px-3 py-2 text-xs text-warning">
            {t('notebook.trashCascadeWarning')}
          </p>
        )}
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={busy}
            className="max-md:min-h-11"
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void confirm()}
            disabled={busy}
            className="max-md:min-h-11"
          >
            {busy ? '…' : t('notebook.moveToTrash')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
