'use client'

import { PenLine, Sparkles, Upload } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { GeneratedCover } from '@/components/generated-cover'
import { getNotebookHue, INBOX_HUE } from '@/lib/theme/notebook-colors'
import { DashboardSection, DashboardSectionLink } from '@/components/dashboard-widget-title-row'

interface ResumeNote {
  id: string
  title: string | null
  excerpt: string
  notebookName: string
  /** Raw `Notebook.color` (palette key or legacy hex); null for the inbox. */
  notebookColor: string | null
  updatedAt: string
  notebookId: string | null
  /** A real image of the note (first attachment or inline image), if any. */
  cover?: string | null
}

interface DashboardResumeHeroProps {
  notes: ResumeNote[]
  loading?: boolean
  onSelect: (id: string, notebookId: string | null) => void
  onCaptureFocus?: () => void
  /** Offered while the account has no note yet. */
  onShowExample?: () => void
  onImport?: () => void
  exampleLoading?: boolean
  formatRelativeTime: (date: string) => string
  prefersReducedMotion?: boolean
}

function resumeDisplayTitle(note: ResumeNote, fallback: string): string {
  const titled = note.title?.trim()
  if (titled) return titled
  const excerpt = note.excerpt?.trim()
  if (!excerpt) return fallback
  return excerpt.length > 80 ? `${excerpt.slice(0, 80).trim()}…` : excerpt
}

/**
 * "Resume here" : the last three notes as cards. A real image always wins; otherwise a
 * generated cover in the notebook hue — never for an inbox note, which shows its text. The third
 * card shows its text instead, unless it has a real image. On phones the
 * cards scroll sideways.
 */
export function DashboardResumeHero({
  notes,
  loading,
  onSelect,
  onCaptureFocus,
  onShowExample,
  onImport,
  exampleLoading,
  formatRelativeTime,
}: DashboardResumeHeroProps) {
  const { t } = useLanguage()
  const untitled = t('homeDashboard.untitled')
  const visible = notes.slice(0, 3)

  return (
    <DashboardSection widgetId="resume" title={t('homeDashboard.continue')}>
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={cn(
                'h-[236px] animate-pulse rounded-2xl bg-muted motion-reduce:animate-none',
                i > 0 && 'max-sm:hidden',
              )}
            />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="py-1">
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            {t('homeDashboard.resumeEmptyHint')}
          </p>
          <div className="mt-1.5 -ms-1.5 flex flex-wrap gap-x-2">
            {onCaptureFocus && (
              <DashboardSectionLink onClick={onCaptureFocus}>
                <PenLine size={12} aria-hidden />
                {t('homeDashboard.resumeEmptyCta')}
              </DashboardSectionLink>
            )}
            {onShowExample && (
              <DashboardSectionLink onClick={onShowExample}>
                <Sparkles size={12} aria-hidden />
                {exampleLoading
                  ? t('onboarding.creating_demo_notes')
                  : t('onboarding.step_notes_demo')}
              </DashboardSectionLink>
            )}
            {onImport && (
              <DashboardSectionLink onClick={onImport}>
                <Upload size={12} aria-hidden />
                {t('onboarding.step_notes_import')}
              </DashboardSectionLink>
            )}
          </div>
        </div>
      ) : (
        <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
          {visible.map((note, idx) => {
            const hue = note.notebookId
              ? getNotebookHue({ id: note.notebookId, color: note.notebookColor })
              : INBOX_HUE
            // No generated cover for an inbox note: grey look-alike covers tell nothing apart,
            // the title and the first lines do. The third card shows its text too.
            const textCard =
              !note.cover && (!note.notebookId || (idx === 2 && note.excerpt.trim().length > 0))
            const title = resumeDisplayTitle(note, untitled)
            return (
              <li key={note.id} className="w-[200px] shrink-0 snap-start sm:w-auto">
                <button
                  type="button"
                  onClick={() => onSelect(note.id, note.notebookId)}
                  className="group/card flex h-full w-full flex-col overflow-hidden rounded-[14px] border border-border bg-card text-start transition-shadow duration-150 ease-out hover:shadow-warm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:rounded-2xl"
                >
                  {!textCard && (
                    <span className="block aspect-[2/1] w-full overflow-hidden bg-muted">
                      {note.cover ? (
                        <img
                          src={note.cover}
                          alt=""
                          loading="lazy"
                          className="block h-full w-full object-cover"
                        />
                      ) : (
                        <GeneratedCover seed={note.id} hue={hue} />
                      )}
                    </span>
                  )}
                  <span
                    className={cn(
                      'flex flex-1 flex-col gap-1.5 px-3 pb-3 pt-2.5 sm:px-4 sm:pb-4',
                      textCard ? 'sm:gap-2.5 sm:pt-[18px]' : 'sm:pt-3.5',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground max-sm:hidden">
                      <span
                        className="size-[7px] shrink-0 rounded-[2px]"
                        style={{ backgroundColor: hue.solid }}
                        aria-hidden
                      />
                      <span className="truncate">{note.notebookName}</span>
                      <span aria-hidden>·</span>
                      <span className="shrink-0">{formatRelativeTime(note.updatedAt)}</span>
                    </span>
                    <span className="line-clamp-2 font-serif text-[17px] leading-[1.2] text-foreground transition-colors duration-150 group-hover/card:text-primary sm:text-xl motion-reduce:transition-none">
                      {title}
                    </span>
                    {textCard && note.excerpt.trim().length > 0 && (
                      <span className="line-clamp-4 text-[13px] leading-[1.55] text-muted-foreground max-sm:line-clamp-3">
                        {note.excerpt}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </DashboardSection>
  )
}
