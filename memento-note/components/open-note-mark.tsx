'use client'

import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useOpenNoteIds } from '@/lib/navigation/note-tabs'

/**
 * "This note is open in a tab": a green dot, right after the title in the sidebar, followed by
 * the word on the notebook page. The dot alone is never the only sign: the sidebar title is also
 * darker, and the dot is spoken and has a tooltip. Nothing on a phone, which has no tabs.
 */
export function OpenNoteMark({
  noteId,
  withLabel = false,
  className,
}: {
  noteId: string
  /** On the notebook page there is room for the word; a sidebar row only has the dot. */
  withLabel?: boolean
  className?: string
}) {
  const { t } = useLanguage()
  const isOpen = useOpenNoteIds().has(noteId)
  if (!isOpen) return null
  const hint = t('noteTabs.openHint')
  return (
    <span
      title={hint}
      role={withLabel ? undefined : 'img'}
      aria-label={withLabel ? undefined : hint}
      className={cn('hidden shrink-0 items-center gap-1.5 md:inline-flex', className)}
    >
      <span
        aria-hidden
        className={cn('shrink-0 rounded-full bg-open-mark', withLabel ? 'size-2' : 'size-[7px]')}
      />
      {withLabel && (
        <span className="whitespace-nowrap font-sans text-xs font-medium text-foreground">
          {t('noteTabs.open')}
        </span>
      )}
    </span>
  )
}
