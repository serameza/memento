'use client'

import { useEffect, useRef } from 'react'

/** Thin reading-progress bar. The public layout scrolls inside a fixed container, not the window. */
export function ArticleProgress() {
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = bar.current
    if (!el) return
    const root = document.querySelector<HTMLElement>('[data-public-scroll-root]')
    const target: HTMLElement | Window = root ?? window
    let frame = 0
    const update = () => {
      frame = 0
      const top = root ? root.scrollTop : window.scrollY
      const height = root
        ? root.scrollHeight - root.clientHeight
        : document.documentElement.scrollHeight - window.innerHeight
      const ratio = height > 0 ? Math.min(1, Math.max(0, top / height)) : 0
      el.style.setProperty('--p', String(ratio))
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    target.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      target.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div className="article-progress" aria-hidden="true">
      <div className="article-progress-bar" ref={bar} />
    </div>
  )
}
