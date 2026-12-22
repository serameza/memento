import type { ReactNode } from 'react'
import Link from 'next/link'

/** Frame of the guide. It exists in English only: say so to browsers and screen readers. */
export default function HelpLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="en" dir="ltr" className="min-h-dvh bg-card font-sans text-foreground">
      <a
        href="#guide"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-3 focus:z-20 focus:rounded-lg focus:bg-foreground focus:px-3 focus:py-2 focus:text-sm focus:text-background"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-10 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[84rem] items-center justify-between gap-4 px-5 sm:px-8">
          <Link
            href="/help"
            className="flex items-center gap-2.5 rounded-md font-serif text-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden
              className="flex size-7 items-center justify-center rounded-lg bg-foreground font-serif text-base italic text-background"
            >
              m
            </span>
            Memento guide
          </Link>
          <Link
            href="/home"
            className="rounded-full border border-border bg-card px-4 py-1.5 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Open Memento
          </Link>
        </div>
      </header>
      <main id="guide">{children}</main>
    </div>
  )
}
