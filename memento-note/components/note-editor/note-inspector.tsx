'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import type { NoteInspectorTab } from './types'

/**
 * "Second Brain" inspector: the right panel of the full-page editor.
 * Desktop: a 340 px column inside the canvas on a light warm ground, a 1 px rule at its start, no shadow.
 * Tabs are a segmented control whose active segment is white.
 * Phones: a full-screen sheet.
 */
export function NoteInspector({
  open,
  tab,
  onTabChange,
  onClose,
  connections,
  ai,
  details,
}: {
  open: boolean
  tab: NoteInspectorTab
  onTabChange: (tab: NoteInspectorTab) => void
  onClose: () => void
  connections: ReactNode
  ai: ReactNode
  details: ReactNode
}) {
  const { t } = useLanguage()
  const tabs: Array<{ id: NoteInspectorTab; label: string }> = [
    { id: 'connections', label: t('noteInspector.tabConnections') },
    { id: 'ai', label: t('noteInspector.tabAi') },
    { id: 'details', label: t('noteInspector.tabDetails') },
  ]
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  // Panels mount on first visit and stay mounted while the inspector is open (a chat survives a tab switch).
  const [visited, setVisited] = useState<NoteInspectorTab[]>([tab])
  if (open && !visited.includes(tab)) setVisited([...visited, tab])
  if (!open && visited.length > 1) setVisited([tab])

  // Phones: Escape closes the sheet, and the editor's bottom toolbar hides behind it.
  // (The desktop column stays put while typing.)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.matchMedia('(max-width: 767px)').matches) onClose()
    }
    window.addEventListener('keydown', onKey)
    document.body.classList.add('note-inspector-open')
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('note-inspector-open')
    }
  }, [open, onClose])

  if (!open) return null

  const onTabKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const forward = (e.key === 'ArrowRight') !== rtl
    const next = tabs[(index + (forward ? 1 : tabs.length - 1)) % tabs.length]
    onTabChange(next.id)
    tabRefs.current[next.id]?.focus()
  }

  return (
    <aside
      aria-label={t('noteInspector.title')}
      className={cn(
        // A light wash of the subtle surface over the canvas (opaque: the phone sheet covers the note).
        'flex min-h-0 flex-col bg-[color-mix(in_oklab,var(--surface-subtle)_60%,var(--background))]',
        // Phones: full-screen sheet above the editor
        'max-md:fixed max-md:inset-0 max-md:z-50 max-md:animate-in max-md:slide-in-from-bottom-4 max-md:fade-in max-md:duration-150',
        // Desktop: a column of the canvas
        'md:h-full md:w-[340px] md:shrink-0 md:border-s md:border-border xl:w-[360px]',
      )}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border/70 px-3.5 py-2.5">
        <div
          role="tablist"
          aria-label={t('noteInspector.title')}
          className="flex flex-1 items-center gap-0.5 rounded-[10px] bg-surface-sunken p-[3px]"
        >
          {tabs.map((item, index) => {
            const active = item.id === tab
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[item.id] = el
                }}
                type="button"
                role="tab"
                id={`note-inspector-tab-${item.id}`}
                aria-selected={active}
                aria-controls={`note-inspector-panel-${item.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => onTabChange(item.id)}
                onKeyDown={(e) => onTabKeyDown(e, index)}
                className={cn(
                  'h-[30px] min-w-0 flex-1 truncate rounded-[7px] px-2 text-[13px] transition-colors duration-150 motion-reduce:transition-none',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'bg-card font-medium text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08)]'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label={t('noteInspector.close')}
          title={t('noteInspector.close')}
          className="text-muted-foreground md:hidden"
        >
          <X />
        </Button>
      </div>

      {tabs.map((item) => {
        if (!visited.includes(item.id)) return null
        const active = item.id === tab
        return (
          <div
            key={item.id}
            id={`note-inspector-panel-${item.id}`}
            role="tabpanel"
            aria-labelledby={`note-inspector-tab-${item.id}`}
            hidden={!active}
            className={cn(
              'min-h-0 flex-1 flex-col',
              active ? 'flex' : 'hidden',
              item.id === 'ai' ? 'overflow-hidden' : 'overflow-y-auto overscroll-contain',
            )}
          >
            {item.id === 'connections' ? connections : item.id === 'ai' ? ai : details}
          </div>
        )
      })}
    </aside>
  )
}

/** Section of the inspector: a 13 px heading with its count, then its content. Sections are separated by space. */
export function InspectorSection({
  title,
  count,
  action,
  children,
  className,
  headingId,
}: {
  title: string
  count?: number
  action?: ReactNode
  children: ReactNode
  className?: string
  headingId?: string
}) {
  return (
    <section aria-labelledby={headingId} className={cn('flex flex-col', className)}>
      <div className="mb-1.5 flex min-h-6 items-center gap-1.5">
        <h3 id={headingId} className="text-[13px] font-semibold text-foreground">
          {title}
          {typeof count === 'number' && count > 0 && (
            <span className="font-normal tabular-nums text-muted-foreground"> · {count}</span>
          )}
        </h3>
        {action && <div className="ms-auto flex items-center">{action}</div>}
      </div>
      {children}
    </section>
  )
}

/** Simple row of an inspector list: hairline above, title, one quiet line under it. */
export const INSPECTOR_ROW =
  'group/row flex w-full items-start gap-3 border-t border-border py-2.5 text-start transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none'

/**
 * "Pour aller plus loin": full-width white buttons that open the AI tab with a ready question.
 * Nothing is sent without a click.
 */
export function InspectorDeepenSection() {
  const { t } = useLanguage()
  const items = [
    {
      id: 'gaps',
      label: t('noteInspector.deepenGaps'),
      prompt: t('noteInspector.deepenGapsPrompt'),
    },
    {
      id: 'questions',
      label: t('noteInspector.deepenQuestions'),
      prompt: t('noteInspector.deepenQuestionsPrompt'),
    },
    {
      id: 'next',
      label: t('noteInspector.deepenNext'),
      prompt: t('noteInspector.deepenNextPrompt'),
    },
  ]
  return (
    <InspectorSection title={t('noteInspector.deepenTitleShort')} headingId="note-inspector-deepen">
      <ul className="flex flex-col gap-2">
        {items.map(({ id, label, prompt }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(new CustomEvent('memento-open-ai', { detail: { prompt } }))
              }
              className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2 text-start text-[13px] text-foreground transition-[box-shadow,border-color] duration-150 hover:border-ai/30 hover:shadow-warm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <ArrowRight className="size-4 shrink-0 text-ai rtl:-scale-x-100" aria-hidden />
              <span className="min-w-0 flex-1">{label}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {t('noteInspector.deepenHintShort')}
      </p>
    </InspectorSection>
  )
}
