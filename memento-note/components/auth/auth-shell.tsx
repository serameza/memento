import Link from 'next/link'
import { AppUiScope } from '@/components/app-ui-scope'
import { GeneratedCover } from '@/components/generated-cover'
import { cn } from '@/lib/utils'
import { NOTEBOOK_HUES } from '@/lib/theme/notebook-colors'

/** Covers of imaginary notebooks: the same drawings a new notebook gets. */
const COVERS = [
  { seed: 'cooking', hue: 'sage', className: 'col-span-2' },
  { seed: 'reading', hue: 'ochre', className: '' },
  { seed: 'research', hue: 'indigo', className: 'row-span-2' },
  { seed: 'field-notes', hue: 'clay', className: '' },
  { seed: 'travel', hue: 'plum', className: 'col-span-2' },
]

/** Frame of the sign-in, sign-up and password pages: the form, and covers next to it on large screens. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-ui grid min-h-dvh bg-shell text-foreground lg:grid-cols-2">
      <AppUiScope />
      <div className="flex min-h-dvh flex-col px-6 py-6 sm:px-10">
        <Link
          href="/"
          className="flex w-fit items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            aria-hidden
            className="flex size-7 items-center justify-center rounded-lg bg-foreground font-serif text-[17px] italic leading-none text-background"
          >
            m
          </span>
          <span className="font-serif text-xl leading-none">Memento</span>
        </Link>
        <main className="m-auto w-full max-w-[380px] py-12">{children}</main>
      </div>

      <div
        aria-hidden
        className="sticky top-0 hidden h-dvh grid-cols-2 grid-rows-4 gap-2 p-2 ps-0 lg:grid"
      >
        {COVERS.map(({ seed, hue, className }) => (
          <div key={seed} className={cn('overflow-hidden rounded-xl', className)}>
            <GeneratedCover seed={seed} hue={NOTEBOOK_HUES.find((h) => h.key === hue)!} />
          </div>
        ))}
      </div>
    </div>
  )
}
