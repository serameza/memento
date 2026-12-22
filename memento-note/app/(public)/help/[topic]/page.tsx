import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { HelpContent, NeedsAi } from '@/components/help/help-content'
import { HelpNav } from '@/components/help/help-nav'
import { loadHelpGroups, loadHelpTopic } from '@/lib/help/topics'
import { detectUserLanguage } from '@/lib/i18n/detect-user-language'
import { getServerTranslator } from '@/lib/i18n/server-translator'

type Props = { params: Promise<{ topic: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [language, t] = await Promise.all([detectUserLanguage(), getServerTranslator()])
  const topic = await loadHelpTopic((await params).topic, language)
  return topic ? { title: `${topic.title} · ${t('help.guide')}`, description: topic.summary } : {}
}

export default async function HelpTopicPage({ params }: Props) {
  const [language, t] = await Promise.all([detectUserLanguage(), getServerTranslator()])
  const topic = await loadHelpTopic((await params).topic, language)
  if (!topic) notFound()

  const topics = (await loadHelpGroups(language)).flatMap((group) => group.topics)
  const index = topics.findIndex(({ slug }) => slug === topic.slug)
  const neighbours = [
    { label: t('general.previous'), topic: topics[index - 1], className: '' },
    { label: t('general.next'), topic: topics[index + 1], className: 'sm:text-end' },
  ]

  return (
    <div className="mx-auto grid max-w-[84rem] px-5 sm:px-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12 xl:grid-cols-[15rem_minmax(0,1fr)_13rem]">
      <aside className="hidden lg:block">
        <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto py-10">
          <HelpNav current={topic.slug} />
        </div>
      </aside>

      <article className="mx-auto w-full max-w-[48rem] pb-24 pt-6 lg:pt-12">
        <details className="group mb-8 rounded-xl border border-border bg-card lg:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            {t('help.allChapters')}
            <ChevronDown
              aria-hidden
              className="size-4 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <div className="border-t border-border px-1.5 py-4">
            <HelpNav current={topic.slug} />
          </div>
        </details>

        <h1 className="font-serif text-4xl leading-[1.08] tracking-tight sm:text-5xl">
          {topic.title}
        </h1>
        <p className="mb-10 mt-4 font-serif text-xl leading-relaxed text-muted-foreground">
          {topic.summary}
        </p>
        {topic.needsAi ? (
          <p className="-mt-5 mb-10">
            <NeedsAi />
          </p>
        ) : null}

        <HelpContent markdown={topic.body} sectionIds={topic.sections.map(({ id }) => id)} />

        <nav
          aria-label={`${t('general.previous')} · ${t('general.next')}`}
          className="mt-16 grid gap-6 border-t border-border pt-8 sm:grid-cols-2"
        >
          {neighbours.map(({ label, topic: neighbour, className }) => (
            <div key={label} className={className}>
              {neighbour ? (
                <Link
                  href={`/help/${neighbour.slug}`}
                  className="group inline-block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="block text-[13px] text-muted-foreground">{label}</span>
                  <span className="font-serif text-xl underline-offset-4 group-hover:underline">
                    {neighbour.title}
                  </span>
                </Link>
              ) : null}
            </div>
          ))}
        </nav>
      </article>

      <aside className="hidden xl:block">
        <nav
          aria-label={t('help.onThisPage')}
          className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto py-12 text-[13px]"
        >
          <p className="mb-2 font-medium text-muted-foreground">{t('help.onThisPage')}</p>
          <ul className="space-y-1.5">
            {topic.sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="leading-snug text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </div>
  )
}
