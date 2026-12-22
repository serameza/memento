'use client'

import { cn } from '@/lib/utils'
import { X, Sparkles } from 'lucide-react'

interface LabelBadgeProps {
  label: string
  type?: 'ai' | 'user'
  onRemove?: () => void
  variant?: 'default' | 'filter' | 'clickable'
  onClick?: () => void
  isSelected?: boolean
  isDisabled?: boolean
}

export function LabelBadge({
  label,
  type,
  onRemove,
  variant = 'default',
  onClick,
  isSelected = false,
  isDisabled = false,
}: LabelBadgeProps) {
  const isAI = type === 'ai'

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isDisabled}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold transition-all',
        variant === 'filter' && !isSelected && 'cursor-pointer',
        variant === 'clickable' && 'cursor-pointer',
        isDisabled && 'opacity-50 cursor-not-allowed',
        isSelected
          ? 'bg-foreground text-background border-foreground shadow-sm'
          : isAI
            ? 'bg-brand-accent/10 border-brand-accent/25 text-brand-accent'
            : 'bg-muted-foreground/10 border-muted-foreground/25 text-muted-foreground',
      )}
    >
      {isAI && <Sparkles size={8} className="text-brand-accent/70" />}
      <span className="truncate">{label}</span>
      {onRemove && (
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation()
              onRemove()
            }
          }}
          className="hover:text-destructive transition-colors cursor-pointer"
        >
          <X size={8} />
        </span>
      )}
      {isAI && !isSelected && (
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-accent opacity-75" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-brand-accent" />
        </span>
      )}
    </button>
  )
}
