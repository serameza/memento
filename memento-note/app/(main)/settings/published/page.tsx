'use client'

import { useState, useEffect, useCallback } from 'react'
import { Globe, ExternalLink, Trash2, Loader2, Copy, Check } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { ViewEmpty } from '@/components/view-header'
import { SettingsGroup } from '@/components/settings/settings-rows'

interface PublishedNote {
  id: string
  title: string | null
  publicSlug: string | null
  publishedAt: string | null
}

export default function UserPublishedPage() {
  const { t } = useLanguage()
  const [notes, setNotes] = useState<PublishedNote[]>([])
  const [loading, setLoading] = useState(true)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/user/published')
      const data = await res.json()
      setNotes(data.notes || [])
    } catch {
      toast.error(t('general.error'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    load()
  }, [load])

  const unpublish = async (noteId: string) => {
    try {
      const res = await fetch('/api/notes/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId, action: 'unpublish' }),
      })
      if (res.ok) {
        toast.success(t('richTextEditor.unpublishSuccess'))
        load()
      } else {
        toast.error(t('general.error'))
      }
    } catch {
      toast.error(t('general.error'))
    }
  }

  const copyLink = (slug: string, noteId: string) => {
    const url = `${window.location.origin}/p/${slug}`
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setCopiedId(noteId)
        setTimeout(() => setCopiedId(null), 2000)
        toast.success(t('common.linkCopied'))
      })
      .catch(() => {
        const el = document.createElement('textarea')
        el.value = url
        document.body.appendChild(el)
        el.select()
        document.execCommand('copy')
        document.body.removeChild(el)
        setCopiedId(noteId)
        setTimeout(() => setCopiedId(null), 2000)
        toast.success(t('common.linkCopied'))
      })
  }

  return (
    <SettingsGroup title={t('settings.publishedTitle')} description={t('settings.publishedDesc')}>
      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="size-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
        </div>
      ) : notes.length === 0 ? (
        <ViewEmpty className="py-12" icon={<Globe />} title={t('settings.publishedEmpty')} />
      ) : (
        notes.map((note) => (
          <div key={note.id} className="group flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <a
                href={`/p/${note.publicSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                dir="auto"
                className="block truncate text-sm font-medium text-foreground hover:underline decoration-border underline-offset-2"
              >
                {note.title || t('common.untitled')}
              </a>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="truncate font-mono">/p/{note.publicSlug}</span>
                {note.publishedAt ? (
                  <span className="shrink-0 tabular-nums">
                    · {new Date(note.publishedAt).toLocaleDateString()}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100 motion-reduce:transition-none">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => copyLink(note.publicSlug!, note.id)}
                aria-label={t('common.copyLink')}
                title={t('common.copyLink')}
                className="text-muted-foreground"
              >
                {copiedId === note.id ? (
                  <Check className="size-3.5 text-success" />
                ) : (
                  <Copy className="size-3.5" />
                )}
              </Button>
              <Button asChild variant="ghost" size="icon-sm" className="text-muted-foreground">
                <a
                  href={`/p/${note.publicSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('notes.open')}
                  title={t('notes.open')}
                >
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => unpublish(note.id)}
                aria-label={t('richTextEditor.unpublish')}
                title={t('richTextEditor.unpublish')}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>
        ))
      )}
    </SettingsGroup>
  )
}
