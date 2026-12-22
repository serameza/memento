'use client'

import { useMemo } from 'react'
import { AnimPlayerShell } from '@/components/simulators/anim-player-shell'
import { MathText } from '@/components/interactive-page/math-text'
import { usePageContext } from '@/components/interactive-page/page-context'
import { renderTex } from '@/lib/interactive-page/math-text'
import type { StepsBlock } from '@/lib/interactive-page'
import { cn } from '@/lib/utils'

/**
 * Step-by-step derivation of an EQUATION: each state is revealed line by line, the
 * transformation applied sits beside it. Only for real math (the generator and the
 * validator turn anything else into a timeline).
 */
export function StepsBlockView({ block }: { block: StepsBlock; lang?: string }) {
  const { labels, lang } = usePageContext()
  const steps = block.steps

  const beats = useMemo(
    () =>
      steps.map((s, i) => {
        const text = s.speak || s.rule || ''
        return { id: `st${i + 1}`, speak: { fr: text, en: text } }
      }),
    [steps],
  )

  const rendered = useMemo(() => steps.map((s) => renderTex(s.tex, true)), [steps])

  return (
    <figure className="ip-figure ip-steps">
      <div className="ip-figure-head">
        {block.title ? (
          <MathText as="h3" className="ip-figure-title" text={block.title} />
        ) : (
          <span />
        )}
        <span className="ip-figure-kind">{labels.stepByStep}</span>
      </div>

      <AnimPlayerShell beats={beats} lang={lang}>
        {(stepIndex) => (
          <div className="ip-steps-list">
            {steps.slice(0, stepIndex + 1).map((s, i) => (
              <div key={i} className={cn('ip-step', i === stepIndex && 'is-current')}>
                <span className="ip-step-n">{i + 1}</span>
                <div className="ip-step-eq" dangerouslySetInnerHTML={{ __html: rendered[i] }} />
                {s.rule ? <MathText className="ip-step-rule" text={s.rule} /> : null}
              </div>
            ))}
          </div>
        )}
      </AnimPlayerShell>

      {block.caption ? (
        <MathText as="figcaption" className="ip-caption" text={block.caption} />
      ) : null}

      <noscript>
        <ol className="ip-noscript-list">
          {steps.map((s, i) => (
            <li key={i}>
              <span dangerouslySetInnerHTML={{ __html: rendered[i] }} />
              {s.rule ? <em> ({s.rule})</em> : null}
            </li>
          ))}
        </ol>
      </noscript>
    </figure>
  )
}
