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

/**
 * Frame of the sign-in, sign-up and password pages: the form, and covers next to it on large screens.
 * A `preview` takes the place of the covers, with more room, and shows under the form on phones.
 * `actions` sit opposite the logo.
 * `dir` comes from the server: on a first visit, the browser has no saved language to read it from.
 */
export function AuthShell({
  actions,
  children,
  dir,
  preview,
}: {
  actions?: React.ReactNode
  children: React.ReactNode
  dir: 'rtl' | 'ltr'
  preview?: React.ReactNode
}) {
  return (
    <div
      dir={dir}
      className={cn(
        'app-ui grid min-h-dvh bg-shell text-foreground',
        preview ? 'content-start lg:grid-cols-[2fr_3fr]' : 'lg:grid-cols-2',
      )}
    >
      <AppUiScope />
      <div
        className={cn('flex flex-col px-6 py-6 sm:px-10', preview ? 'lg:min-h-dvh' : 'min-h-dvh')}
      >
        <div className="flex min-h-9 items-center justify-between">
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
          {actions}
        </div>
        <main className={cn('m-auto w-full max-w-[380px]', preview ? 'pt-10 lg:py-12' : 'py-12')}>
          {children}
        </main>
      </div>

      {preview ? (
        <div className="px-6 pb-6 sm:px-10 lg:sticky lg:top-0 lg:h-dvh lg:p-2 lg:ps-0">
          {preview}
        </div>
      ) : (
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
      )}
    </div>
  )
}
