import type { Metadata } from 'next'
import Link from 'next/link'
import { NeedsAi } from '@/components/help/help-content'
import { loadHelpGroups } from '@/lib/help/topics'

export const metadata: Metadata = {
  title: 'Memento guide',
  description: 'How to use Memento, feature by feature, with screenshots.',
}

export default async function HelpIndexPage() {
  const groups = await loadHelpGroups()
  return (
    <div className="mx-auto max-w-[76rem] px-5 pb-24 pt-14 sm:px-8 sm:pt-20">
      <h1 className="font-serif text-5xl leading-[1.05] tracking-tight sm:text-6xl">
        How to use Memento
      </h1>
      <p className="mt-5 max-w-2xl font-serif text-xl leading-relaxed text-muted-foreground">
        Every feature, one page per subject, with screenshots. New here? Begin with{' '}
        <Link
          href="/help/first-steps"
          className="text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
        >
          First steps
        </Link>
        .
      </p>
      {groups.map((group) => (
        <section key={group.title} className="mt-16">
          <h2 className="border-b border-border pb-3 text-[15px] font-semibold">{group.title}</h2>
          <ul>
            {group.topics.map((topic) => (
              <li
                key={topic.slug}
                className="grid gap-x-10 gap-y-5 border-b border-border py-8 sm:grid-cols-[13rem_minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,4fr)_minmax(0,5fr)]"
              >
                <Link
                  href={`/help/${topic.slug}`}
                  tabIndex={-1}
                  aria-hidden
                  className="block aspect-[16/10] overflow-hidden rounded-lg border border-border bg-card shadow-sm transition-shadow hover:shadow-md motion-reduce:transition-none"
                >
                  <img
                    src={`/help/${topic.cover}.webp`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover object-left-top"
                  />
                </Link>
                <div>
                  <h3 className="font-serif text-2xl leading-tight tracking-tight">
                    <Link
                      href={`/help/${topic.slug}`}
                      className="rounded-md underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {topic.title}
                    </Link>
                  </h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
                    {topic.summary}
                  </p>
                  {topic.needsAi ? (
                    <p className="mt-3">
                      <NeedsAi />
                    </p>
                  ) : null}
                </div>
                <ul className="grid content-start gap-x-6 gap-y-2 text-sm sm:col-start-2 sm:grid-cols-2 lg:col-start-auto">
                  {topic.sections.map((section) => (
                    <li key={section.id}>
                      <Link
                        href={`/help/${topic.slug}#${section.id}`}
                        className="text-foreground/85 underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {section.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
