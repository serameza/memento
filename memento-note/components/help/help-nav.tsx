import Link from 'next/link'
import { cn } from '@/lib/utils'
import { loadHelpGroups } from '@/lib/help/topics'
import { detectUserLanguage } from '@/lib/i18n/detect-user-language'
import { getServerTranslator } from '@/lib/i18n/server-translator'

/** List of the chapters. */
export async function HelpNav({ current }: { current?: string }) {
  const t = await getServerTranslator()
  const groups = await loadHelpGroups(await detectUserLanguage())
  return (
    <nav aria-label={t('help.guide')} className="space-y-6 text-sm">
      {groups.map((group) => (
        <div key={group.id}>
          <p className="mb-1.5 px-2.5 text-[13px] font-medium text-muted-foreground">
            {t(`help.groups.${group.id}`)}
          </p>
          <ul>
            {group.topics.map((topic) => (
              <li key={topic.slug}>
                <Link
                  href={`/help/${topic.slug}`}
                  aria-current={topic.slug === current ? 'page' : undefined}
                  className={cn(
                    'block rounded-lg px-2.5 py-1.5 leading-snug text-foreground/85 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    topic.slug === current && 'bg-accent font-medium text-foreground',
                  )}
                >
                  {topic.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}
