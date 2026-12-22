'use client'

import { useMemo } from 'react'
import 'katex/dist/katex.min.css'
import { plainText, renderTex, splitMath } from '@/lib/interactive-page/math-text'
import { cn } from '@/lib/utils'

/** Render node/callout label: plain lines + inline $KaTeX$. */
export function DemoRichLabel({
  text,
  className,
  lit,
}: {
  text: string
  className?: string
  lit?: boolean
}) {
  const lines = useMemo(() => text.split(/\\n|\n/).map((line) => splitMath(line)), [text])

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-0.5 text-center leading-snug',
        className,
      )}
    >
      {lines.map((parts, i) => (
        <div
          key={i}
          className={cn(
            'flex flex-wrap items-center justify-center gap-x-1',
            i === 0
              ? lit
                ? 'text-[13px] font-semibold tracking-tight'
                : 'text-[12.5px] font-semibold tracking-tight'
              : 'text-[12px] font-medium opacity-90',
          )}
        >
          {parts.map((p, j) => {
            if (p.type === 'math') {
              return (
                <span
                  key={j}
                  className="katex-node inline-block [&_.katex]:text-[0.95em]"
                  dangerouslySetInnerHTML={{ __html: renderTex(p.value) }}
                />
              )
            }
            return <span key={j}>{plainText(p.value)}</span>
          })}
        </div>
      ))}
    </div>
  )
}
