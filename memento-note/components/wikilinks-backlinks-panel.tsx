'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { InspectorSection, INSPECTOR_ROW } from '@/components/note-editor/note-inspector'
import { useRouter } from 'next/navigation'
import { useLanguage } from '@/lib/i18n'

interface BacklinkNote {
  id: string
  title: string | null
  updatedAt: string
  notebookId: string | null
}

interface Backlink {
  id: string
  sourceNote: BacklinkNote
  contextSnippet: string | null
  createdAt: string
}

interface WikilinksBacklinksPanelProps {
  noteId: string
  className?: string
  /** Show the heading and an empty message when no note links here (inspector). */
  showEmpty?: boolean
}

export function WikilinksBacklinksPanel({
  noteId,
  className,
  showEmpty = false,
}: WikilinksBacklinksPanelProps) {
  const { t } = useLanguage()
  const [backlinks, setBacklinks] = useState<Backlink[]>([])
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    if (!noteId) return
    setLoading(true)
    fetch(`/api/notes/${noteId}/backlinks`)
      .then((r) => r.json())
      .then((data) => setBacklinks(data.backlinks || []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [noteId])

  if (!showEmpty && backlinks.length === 0) return null

  return (
    <InspectorSection
      title={t('editor.backlinks')}
      count={backlinks.length}
      headingId="backlinks-heading"
      className={className}
    >
      {loading && backlinks.length === 0 ? (
        <div className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          {t('common.loading')}
        </div>
      ) : backlinks.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t('noteInspector.noBacklinks')}
        </p>
      ) : (
        <ul className="border-b border-border">
          {backlinks.map((bl) => (
            <li key={bl.id}>
              <button
                type="button"
                onClick={() => router.push(`/notes/${bl.sourceNote.id}`)}
                className={INSPECTOR_ROW}
              >
                <span className="min-w-0 flex-1">
                  <span
                    className="block truncate text-sm text-foreground decoration-border underline-offset-2 group-hover/row:underline"
                    dir="auto"
                  >
                    {bl.sourceNote.title || t('notes.untitled')}
                  </span>
                  {bl.contextSnippet && (
                    <span
                      className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted-foreground"
                      dir="auto"
                    >
                      …{bl.contextSnippet}…
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </InspectorSection>
  )
}
