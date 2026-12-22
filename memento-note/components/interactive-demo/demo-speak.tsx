'use client'

import { useEffect, useMemo, useState } from 'react'
import { marked } from 'marked'
import { sanitizeRichHtml } from '@/lib/sanitize-content'
import { protectMath } from '@/lib/interactive-page/math-text'
import 'katex/dist/katex.min.css'

/**
 * Render demo `speak`: light markdown + inline $KaTeX$ via the note pipeline pieces.
 */
export function DemoSpeak({ speak, className }: { speak: string; className?: string }) {
  const html = useMemo(() => {
    const { text, restore } = protectMath(speak)
    const md = marked.parse(text, { gfm: true, breaks: true }) as string
    return sanitizeRichHtml(restore(md))
  }, [speak])

  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />
}

export function useDarkMode(): boolean {
  // false on the server AND on the first client render (same markup → no hydration mismatch);
  // the effect below switches to the real theme right after.
  const [isDark, setIsDark] = useState(false)

  useEffect(() => {
    const check = () => setIsDark(document.documentElement.classList.contains('dark'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => obs.disconnect()
  }, [])

  return isDark
}
