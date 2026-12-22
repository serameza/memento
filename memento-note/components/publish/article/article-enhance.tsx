'use client'

import { useEffect } from 'react'

/**
 * Invisible client island:
 *  - highlights the section being read in the table of contents,
 *  - folds the mobile table of contents after a choice,
 *  - gives the document the language and direction of the NOTE (the root layout only knows the visitor's).
 */
export function ArticleEnhance({
  ids,
  lang,
  dir,
}: {
  ids: string[]
  lang: string
  dir: 'ltr' | 'rtl'
}) {
  const idsKey = ids.join('\u0000')
  useEffect(() => {
    const html = document.documentElement
    const prev = { lang: html.getAttribute('lang'), dir: html.getAttribute('dir') }
    // The app's language providers set lang/dir from the visitor's language after mount (and again if it
    // changes): keep the NOTE's values for as long as the article is on screen.
    const assert = () => {
      if (html.getAttribute('lang') !== lang) html.setAttribute('lang', lang)
      if (html.getAttribute('dir') !== dir) html.setAttribute('dir', dir)
    }
    assert()
    const observer = new MutationObserver(assert)
    observer.observe(html, { attributes: true, attributeFilter: ['lang', 'dir'] })
    return () => {
      observer.disconnect()
      if (prev.lang) html.setAttribute('lang', prev.lang)
      else html.removeAttribute('lang')
      if (prev.dir) html.setAttribute('dir', prev.dir)
      else html.removeAttribute('dir')
    }
  }, [lang, dir])

  useEffect(() => {
    const scrollRoot = document.querySelector<HTMLElement>('[data-public-scroll-root]')
    const links = Array.from(
      document.querySelectorAll<HTMLAnchorElement>('.article-root .article-toc-link'),
    )
    const closers: Array<() => void> = []

    // folding the mobile contents once a link is used
    document
      .querySelectorAll<HTMLDetailsElement>('.article-root .article-toc-mobile')
      .forEach((details) => {
        const onClick = (e: Event) => {
          if ((e.target as HTMLElement).closest('a')) details.open = false
        }
        details.addEventListener('click', onClick)
        closers.push(() => details.removeEventListener('click', onClick))
      })

    if (!idsKey || links.length === 0) return () => closers.forEach((c) => c())

    const headings = idsKey
      .split('\u0000')
      .filter(Boolean)
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el))
    const target: HTMLElement | Window = scrollRoot ?? window
    let frame = 0
    let current = ''

    const update = () => {
      frame = 0
      const offset = (scrollRoot ? scrollRoot.getBoundingClientRect().top : 0) + 120
      let active = headings[0]?.id ?? ''
      for (const h of headings) {
        if (h.getBoundingClientRect().top - offset <= 0) active = h.id
        else break
      }
      // at the very bottom the last section wins, even if its heading never reached the reading line
      const atBottom = scrollRoot
        ? scrollRoot.scrollTop + scrollRoot.clientHeight >= scrollRoot.scrollHeight - 4
        : window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4
      if (atBottom && headings.length) active = headings[headings.length - 1].id
      if (active === current) return
      current = active
      for (const a of links) {
        const on = a.getAttribute('href') === `#${active}`
        if (on) a.setAttribute('aria-current', 'location')
        else a.removeAttribute('aria-current')
      }
      // keep the active entry visible in the sticky list without scrolling the page
      const activeLink = links.find(
        (a) => a.getAttribute('aria-current') === 'location' && a.offsetParent !== null,
      )
      const list = activeLink?.closest<HTMLElement>('.article-toc')
      if (activeLink && list) {
        const top = activeLink.offsetTop
        if (top < list.scrollTop + 24 || top > list.scrollTop + list.clientHeight - 48)
          list.scrollTop = top - list.clientHeight / 3
      }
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
      closers.forEach((c) => c())
    }
  }, [idsKey])

  return null
}
