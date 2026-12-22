'use client'

import { useId, useState } from 'react'
import { HelpCircle, ChevronDown, ExternalLink } from 'lucide-react'
import { cn } from '@/lib/utils'

interface HelpStep {
  icon?: string
  text: string
  link?: { label: string; href: string }
}

interface SettingsHelpBoxProps {
  title: string
  steps: HelpStep[]
  defaultOpen?: boolean
  className?: string
  /** `inline`: a discreet text disclosure, for help nested in a settings row. */
  variant?: 'box' | 'inline'
}

/** Quiet disclosure with numbered steps. */
export function SettingsHelpBox({
  title,
  steps,
  defaultOpen = false,
  className,
  variant = 'box',
}: SettingsHelpBoxProps) {
  const [open, setOpen] = useState(defaultOpen)
  const panelId = useId()

  if (variant === 'inline') {
    return (
      <div className={className}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={panelId}
          className="inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <HelpCircle className="size-3.5 shrink-0" />
          {title}
          <ChevronDown
            className={cn(
              'size-3 shrink-0 transition-transform duration-150 motion-reduce:transition-none',
              open && 'rotate-180',
            )}
          />
        </button>
        {open && (
          <Steps
            id={panelId}
            steps={steps}
            className="mt-2 rounded-xl bg-surface-subtle px-3.5 py-3"
          />
        )}
      </div>
    )
  }

  return (
    <div className={cn('rounded-2xl bg-surface-subtle', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center gap-2.5 rounded-2xl px-4 py-3 text-start text-[13px] font-medium text-foreground transition-colors duration-150 ease-out hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-5"
      >
        <HelpCircle className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex-1">{title}</span>
        <ChevronDown
          className={cn(
            'size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </button>

      {open && <Steps id={panelId} steps={steps} className="px-4 pb-4 pt-1 sm:px-5" />}
    </div>
  )
}

function Steps({ id, steps, className }: { id: string; steps: HelpStep[]; className?: string }) {
  return (
    <ol id={id} className={cn('space-y-2', className)}>
      {steps.map((step, i) => (
        <li
          key={i}
          className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted-foreground"
        >
          <span className="w-4 shrink-0 text-end font-mono text-xs leading-[1.6rem] text-muted-foreground tabular-nums">
            {step.icon ?? i + 1}
          </span>
          <span className="min-w-0">
            {step.text}
            {step.link && (
              <>
                {' '}
                <a
                  href={step.link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground"
                >
                  {step.link.label}
                  <ExternalLink className="size-3" />
                </a>
              </>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}
