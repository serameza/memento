'use client'

import { useState, useEffect, useCallback } from 'react'
import { Globe, Trash2, ExternalLink, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { ViewEmpty } from '@/components/view-header'
import { SettingsPill } from '@/components/settings/settings-rows'
import {
  AdminHeader,
  AdminPage,
  AdminTable,
  adminIconButton,
  adminMono,
  adminRowActions,
  adminTd,
  adminTh,
  adminTr,
  countLabel,
} from '@/components/admin-ui'

interface PublishedNote {
  id: string
  title: string | null
  publicSlug: string | null
  publishedAt: string | null
  user: { name: string | null }
  _count?: { reports: number }
}

export default function PublishedAdminPage() {
  const { t, language } = useLanguage()
  const [notes, setNotes] = useState<PublishedNote[]>([])
  const [loading, setLoading] = useState(true)
  const base = 'appViews.admin.published'

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/published')
      const data = await res.json()
      setNotes(data.notes || [])
    } catch {
      toast.error(t(`${base}.error`))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    load()
  }, [load])

  const forceUnpublish = async (noteId: string) => {
    try {
      const res = await fetch('/api/admin/published', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId }),
      })
      if (res.ok) {
        toast.success(t(`${base}.unpublished`))
        load()
      } else {
        toast.error(t(`${base}.error`))
      }
    } catch {
      toast.error(t(`${base}.error`))
    }
  }

  const nf = new Intl.NumberFormat(language)
  const fmt = (n: number) => nf.format(n)
  const reported = notes.filter((n) => (n._count?.reports ?? 0) > 0).length
  const intro = loading
    ? undefined
    : notes.length === 0
      ? t(`${base}.introZero`)
      : [
          countLabel(t, `${base}.intro`, notes.length, fmt),
          countLabel(t, `${base}.reported`, reported, fmt),
        ].join(' ')

  return (
    <AdminPage>
      <AdminHeader title={t('admin.sidebar.published')} intro={intro} />

      {loading ? (
        <div className="flex justify-center py-16" role="status" aria-label={t(`${base}.loading`)}>
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground motion-reduce:animate-none" />
        </div>
      ) : notes.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card">
          <ViewEmpty icon={<Globe />} title={t(`${base}.empty`)} />
        </div>
      ) : (
        <AdminTable tableClassName="min-w-[40rem]">
          <caption className="sr-only">{t('admin.sidebar.published')}</caption>
          <thead>
            <tr>
              <th scope="col" className={adminTh}>
                {t(`${base}.colTitle`)}
              </th>
              <th scope="col" className={adminTh}>
                {t(`${base}.colAuthor`)}
              </th>
              <th scope="col" className={adminTh}>
                {t(`${base}.colDate`)}
              </th>
              <th scope="col" className={adminTh}>
                {t(`${base}.colReports`)}
              </th>
              <th scope="col" className={cn(adminTh, 'text-end')}>
                <span className="sr-only">{t('admin.users.table.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {notes.map((note) => {
              const reports = note._count?.reports ?? 0
              return (
                <tr key={note.id} className={adminTr}>
                  <td className={cn(adminTd, 'max-w-[20rem]')}>
                    <p className="truncate font-medium text-foreground">
                      {note.title || t(`${base}.untitled`)}
                    </p>
                    {note.publicSlug ? (
                      <p className={cn(adminMono, 'truncate')}>/p/{note.publicSlug}</p>
                    ) : null}
                  </td>
                  <td className={cn(adminTd, 'text-muted-foreground')}>
                    {note.user?.name || t(`${base}.unknownAuthor`)}
                  </td>
                  <td className={cn(adminTd, adminMono, 'whitespace-nowrap')}>
                    {note.publishedAt
                      ? new Date(note.publishedAt).toLocaleDateString(language)
                      : '—'}
                  </td>
                  <td className={adminTd}>
                    {reports > 0 ? (
                      <SettingsPill dot tone="destructive">
                        {countLabel(t, `${base}.reports`, reports, fmt)}
                      </SettingsPill>
                    ) : (
                      <span className={adminMono}>0</span>
                    )}
                  </td>
                  <td className={cn(adminTd, 'py-2')}>
                    <div className={adminRowActions}>
                      <a
                        href={`/p/${note.publicSlug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={adminIconButton}
                        title={t(`${base}.view`)}
                        aria-label={t(`${base}.view`)}
                      >
                        <ExternalLink size={15} />
                      </a>
                      <button
                        type="button"
                        onClick={() => forceUnpublish(note.id)}
                        className={cn(
                          adminIconButton,
                          'hover:bg-destructive/10 hover:text-destructive',
                        )}
                        title={t(`${base}.unpublish`)}
                        aria-label={t(`${base}.unpublish`)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </AdminTable>
      )}
    </AdminPage>
  )
}
