'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Search, Sparkles, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n'
import { semanticSearch } from '@/app/actions/semantic-search'
import { useAiConsent } from '@/components/legal/ai-consent-provider'

interface SearchResult {
  id: string
  title: string | null
  snippet?: string
}

interface Props {
  onDone: () => void
  locale: string
}

export function OnboardingStepAha({ onDone, locale }: Props) {
  const { t } = useLanguage()
  const { requestAiConsent } = useAiConsent()
  const lang = locale.split('-')[0].toLowerCase()

  // The example question is pre-filled, never sent: the search runs only on the user's click.
  const [query, setQuery] = useState(() => t('onboarding.step_aha_example'))
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  async function handleSearch() {
    const q = query.trim()
    if (!q) return
    if (!(await requestAiConsent())) return
    setLoading(true)
    try {
      const res = await semanticSearch(q, { limit: 5 })
      const hits = res.results.map((r) => ({
        id: r.noteId,
        title: r.title,
        snippet: r.content?.slice(0, 80),
      }))
      setResults(hits)
      setSearched(true)
    } catch {
      setResults([])
      setSearched(true)
    } finally {
      setLoading(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="flex w-full flex-col"
    >
      <p className="flex items-center gap-1.5 text-xs font-medium text-ai">
        <Sparkles className="size-3" aria-hidden />
        {t('appViews.onboarding.ahaKicker')}
      </p>
      <h2
        className="mt-1.5 break-words font-serif text-[36px] font-normal leading-[1.05] tracking-[-0.02em] text-foreground sm:text-[42px]"
        dir="auto"
      >
        {t('onboarding.step_aha_title')}
      </h2>
      <p className="mt-3 font-serif text-[20px] leading-[1.45] text-body-ink">
        {t('onboarding.step_aha_subtitle')}
      </p>

      <div
        className={`mt-7 flex w-full items-center overflow-hidden rounded-full border bg-background transition-colors duration-150 focus-within:ring-2 focus-within:ring-ring ${searched ? 'border-border' : 'border-ai/35'}`}
      >
        <Search className="ms-4 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
          dir={['fa', 'ar'].includes(lang) ? 'rtl' : 'ltr'}
          aria-label={t('onboarding.step_aha_search_aria')}
        />
        <button
          type="button"
          onClick={handleSearch}
          disabled={loading || !query.trim()}
          aria-label={t('onboarding.step_aha_search_button')}
          className="me-1.5 flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-ai/20 bg-ai-soft px-3.5 text-[13px] font-medium text-ai transition-colors hover:border-ai/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          {loading ? (
            <span
              className="block size-3.5 animate-spin rounded-full border-2 border-ai/30 border-t-ai motion-reduce:animate-none"
              aria-hidden
            />
          ) : (
            <Sparkles className="size-3.5" aria-hidden />
          )}
          <span className="max-sm:sr-only">{t('onboarding.step_aha_search_button')}</span>
        </button>
      </div>

      <AnimatePresence>
        {searched && results !== null && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="mt-4 w-full"
            aria-live="polite"
          >
            {results.length === 0 ? (
              <p className="py-2 font-serif text-lg text-muted-foreground">
                {t('onboarding.no_results')}
              </p>
            ) : (
              <>
                <ul className="border-y border-border">
                  {results.slice(0, 3).map((r, i) => (
                    <motion.li
                      key={r.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.06 }}
                      className="border-b border-border py-2.5 last:border-b-0"
                    >
                      <p
                        className="truncate font-serif text-[17px] leading-[1.3] text-foreground"
                        dir="auto"
                      >
                        {r.title ?? t('notes.untitled')}
                      </p>
                      {r.snippet && (
                        <p className="mt-0.5 truncate text-[13px] text-muted-foreground" dir="auto">
                          {r.snippet}
                        </p>
                      )}
                    </motion.li>
                  ))}
                </ul>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <Button variant="ink" onClick={onDone} className="mt-8 h-11 w-full text-sm">
        {t('onboarding.step_aha_cta')}
        <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
      </Button>
    </motion.div>
  )
}
