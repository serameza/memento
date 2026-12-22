'use client'

import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export function NoteSelectCheckbox({
  checked,
  onToggle,
  label,
  className,
}: {
  checked: boolean
  onToggle: () => void
  label: string
  className?: string
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      className={cn(
        'flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-150',
        checked
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-input/60 bg-background hover:border-foreground/50',
        className,
      )}
    >
      {checked ? <Check size={12} strokeWidth={3} /> : null}
    </button>
  )
}
