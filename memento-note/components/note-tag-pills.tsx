'use client'

import { Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

type LabelDef = { name: string; type?: 'ai' | 'user' | string }

/** Labels of a note as minimal pills. */
export function NoteTagPills({
  labelNames,
  allLabels,
  max = 3,
  className,
}: {
  labelNames: string[] | null | undefined
  allLabels?: LabelDef[] | null
  max?: number
  className?: string
}) {
  if (!labelNames?.length) return null
  const shown = labelNames.slice(0, max)
  const rest = labelNames.length - shown.length
  return (
    <div className={cn('flex min-w-0 flex-wrap items-center gap-1.5', className)}>
      {shown.map((name) => {
        const isAI = allLabels?.find((l) => l.name === name)?.type === 'ai'
        return (
          <span
            key={name}
            className="inline-flex max-w-[12rem] items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground"
          >
            {isAI && <Sparkles size={10} className="shrink-0 text-ai" aria-hidden />}
            <span className="truncate" dir="auto">
              {name}
            </span>
          </span>
        )
      })}
      {rest > 0 && (
        <span className="font-mono text-xs tabular-nums text-muted-foreground">+{rest}</span>
      )}
    </div>
  )
}
