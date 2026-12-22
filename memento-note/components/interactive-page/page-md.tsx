'use client'

import { useMemo } from 'react'
import { marked } from 'marked'
import 'katex/dist/katex.min.css'
import { sanitizeRichHtml } from '@/lib/sanitize-content'
import { protectMath, renderTex } from '@/lib/interactive-page/math-text'
import { MathText } from '@/components/interactive-page/math-text'
import { cn } from '@/lib/utils'

/** Light markdown + inline $KaTeX$ for page prose / callouts / narration. */
export function PageMd({ md, className }: { md: string; className?: string }) {
  const html = useMemo(() => {
    const { text, restore } = protectMath(md)
    const out = marked.parse(text, { gfm: true, breaks: true }) as string
    return sanitizeRichHtml(restore(out))
  }, [md])

  return (
    <div
      className={cn('ip-md article-prose', className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

export function PageFormula({ tex, caption }: { tex: string; caption?: string }) {
  const html = useMemo(() => renderTex(tex, true), [tex])

  return (
    <figure className="ip-formula">
      <div className="ip-formula-body" dangerouslySetInnerHTML={{ __html: html }} />
      {caption ? (
        <figcaption>
          <MathText text={caption} />
        </figcaption>
      ) : null}
    </figure>
  )
}
