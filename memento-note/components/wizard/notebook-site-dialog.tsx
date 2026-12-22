'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Wand2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { useLanguage } from '@/lib/i18n'
import { aiErrorMessage } from '@/lib/ai/ai-error-message'
import { copyTextToClipboard } from '@/lib/editor/copy-text-to-clipboard'
import type { ArticleTheme } from '@/lib/publish/article-types'
import { SITE_DESCRIPTION_MAX } from '@/lib/publish/site-types'
import { cn } from '@/lib/utils'
import { ThemePicker } from '@/components/publish/theme-picker'
import { SlugField, slugIsUsable, type SlugStatus } from '@/components/publish/slug-field'
import { SeoSection } from '@/components/publish/seo-section'
import { PreviewPane } from '@/components/publish/preview-pane'
import { SiteNotePicker, type SiteNoteItem } from '@/components/publish/site-note-picker'

/** What GET /api/notebooks/[id]/publish returns. */
interface ServerState {
  notebook: { id: string; name: string }
  site: null | {
    slug: string
    isPublic: boolean
    publishedAt: string
    theme: ArticleTheme
    description: string
    indexable: boolean
    isLegacy: boolean
    isStale: boolean
    changedNoteIds: string[]
  }
  notes: SiteNoteItem[]
  defaultSlug: string
}

interface Form {
  theme: ArticleTheme
  description: string
  slug: string
  indexable: boolean
  items: SiteNoteItem[]
}

interface NotebookSiteDialogProps {
  notebookId: string
  notebookName: string
  onClose: () => void
}

function formFromServer(s: ServerState): Form {
  return {
    theme: s.site?.theme ?? 'magazine',
    description: s.site?.description ?? '',
    slug: s.site?.slug ?? s.defaultSlug,
    indexable: s.site?.indexable ?? false,
    items: s.notes,
  }
}

function selectedIds(items: SiteNoteItem[]): string[] {
  return items.filter((i) => i.selected).map((i) => i.id)
}

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(id)
  }, [value, delay])
  return debounced
}

function SectionTitle({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-2">
      <h3 className="text-xs font-medium text-muted-foreground">{children}</h3>
      {hint}
    </div>
  )
}

export function NotebookSiteDialog({ notebookId, notebookName, onClose }: NotebookSiteDialogProps) {
  const { t } = useLanguage()
  const { requestAiConsent } = useAiConsent()
  const endpoint = `/api/notebooks/${encodeURIComponent(notebookId)}/publish`

  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')
  const [server, setServer] = useState<ServerState | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [slugStatus, setSlugStatus] = useState<SlugStatus>('idle')
  const [tab, setTab] = useState<'settings' | 'preview'>('settings')
  const [busy, setBusy] = useState<null | 'publish' | 'unpublish'>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmUnpublish, setConfirmUnpublish] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [reloadNonce, setReloadNonce] = useState(0)

  useEffect(() => {
    document.body.setAttribute('data-publish-dialog', '')
    return () => document.body.removeAttribute('data-publish-dialog')
  }, [])

  const origin = typeof window !== 'undefined' ? window.location.origin : ''

  const load = useCallback(async () => {
    const res = await fetch(endpoint, { cache: 'no-store' })
    if (!res.ok) throw new Error('load')
    const data = (await res.json()) as ServerState
    setServer(data)
    setForm(formFromServer(data))
    return data
  }, [endpoint])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        await load()
        if (!cancelled) {
          setReloadNonce((n) => n + 1)
          setPhase('ready')
        }
      } catch {
        if (!cancelled) setPhase('error')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [load])

  const previewSettings = useDebounced(
    form
      ? { theme: form.theme, description: form.description, ids: selectedIds(form.items).join(',') }
      : null,
    450,
  )
  const previewSrc = useMemo(() => {
    if (!previewSettings) return null
    const qs = new URLSearchParams({ theme: previewSettings.theme, ids: previewSettings.ids })
    if (previewSettings.description.trim())
      qs.set('description', previewSettings.description.trim())
    qs.set('r', String(reloadNonce))
    return `/publish-preview/site/${encodeURIComponent(notebookId)}?${qs.toString()}`
  }, [previewSettings, notebookId, reloadNonce])

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f))
    setError(null)
  }

  const published = Boolean(server?.site?.isPublic)
  const offlineWithSettings = Boolean(server?.site && !server.site.isPublic)
  const selectedCount = form ? selectedIds(form.items).length : 0

  const settingsChanged = useMemo(() => {
    if (!server?.site || !form) return false
    const base = formFromServer(server)
    return (
      base.theme !== form.theme ||
      base.description.trim() !== form.description.trim() ||
      base.slug !== form.slug ||
      base.indexable !== form.indexable ||
      selectedIds(base.items).join('|') !== selectedIds(form.items).join('|')
    )
  }, [server, form])

  const needsUpdate = Boolean(
    published && server?.site && (server.site.isStale || server.site.isLegacy || settingsChanged),
  )
  const publicPath = server?.site ? `/c/${server.site.slug}` : ''
  const publicUrl = publicPath ? `${origin}${publicPath}` : ''
  const slugOk = slugIsUsable(slugStatus)
  const canSubmit = !busy && slugOk && selectedCount > 0

  const failureText = (res: Response, data: Record<string, unknown>): string => {
    if (res.status === 503 || data.errorKey === 'publish.moderationUnavailable')
      return t('publish.moderationUnavailable')
    if (data.error === 'blocked') {
      const reason =
        typeof data.reason === 'string' && data.reason.trim() ? ` ${data.reason.trim()}` : ''
      return `${t('publish.blocked')}${reason}`
    }
    if (typeof data.errorKey === 'string') {
      const translated = t(data.errorKey)
      if (translated && translated !== data.errorKey) return translated
    }
    return t('general.error')
  }

  const submit = async () => {
    if (!form || !canSubmit) return
    setBusy('publish')
    setError(null)
    try {
      const wasPublished = published
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selectedNoteIds: selectedIds(form.items),
          theme: form.theme,
          description: form.description.trim(),
          slug: form.slug,
          indexable: form.indexable,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.slug) {
        setError(failureText(res, data))
        return
      }
      await load()
      setReloadNonce((n) => n + 1)
      toast.success(
        wasPublished ? t('notebookSite.toastUpdated') : t('notebookSite.toastPublished'),
      )
    } catch {
      setError(t('general.error'))
    } finally {
      setBusy(null)
    }
  }

  const unpublish = async () => {
    if (busy) return
    setBusy('unpublish')
    setError(null)
    try {
      const res = await fetch(endpoint, { method: 'DELETE' })
      if (!res.ok) {
        setError(failureText(res, await res.json().catch(() => ({}))))
        return
      }
      await load()
      setConfirmUnpublish(false)
      toast.success(t('notebookSite.toastUnpublished'))
    } catch {
      setError(t('general.error'))
    } finally {
      setBusy(null)
    }
  }

  const suggest = async () => {
    if (!form || suggesting || selectedCount === 0) return
    if (!(await requestAiConsent())) return
    setSuggesting(true)
    setError(null)
    try {
      const res = await fetch('/api/ai/notebook-site-describe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notebookId, noteIds: selectedIds(form.items) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || typeof data.description !== 'string') {
        toast.error(aiErrorMessage(data, t, { fallbackKey: 'ai.genericError' }))
        return
      }
      set('description', data.description.slice(0, SITE_DESCRIPTION_MAX))
      toast.success(t('notebookSite.descriptionSuggested'))
    } catch {
      toast.error(t('ai.genericError'))
    } finally {
      setSuggesting(false)
    }
  }

  const copyLink = async () => {
    if (!publicUrl) return
    if (await copyTextToClipboard(publicUrl)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  const site = server?.site
  const statusLabel = !site
    ? t('notebookSite.statusDraft')
    : !site.isPublic
      ? t('notebookSite.statusOffline')
      : site.isLegacy
        ? t('notebookSite.statusLegacy')
        : site.isStale
          ? t('notebookSite.statusStale')
          : settingsChanged
            ? t('notebookSite.statusChanged')
            : t('notebookSite.statusOnline')
  const controlsDisabled = busy !== null

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        className="flex h-[min(52rem,94dvh)] w-[min(78rem,96vw)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3.5 pe-12">
          <div className="min-w-0 flex-1">
            <DialogTitle className="font-serif text-xl font-normal">
              {t('notebookSite.title')}
            </DialogTitle>
            <DialogDescription className="mt-0.5 hidden truncate text-xs sm:block">
              {t('notebookSite.dialogDescription', { name: notebookName })}
            </DialogDescription>
          </div>
          {phase === 'ready' && server && (
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
                published && !needsUpdate
                  ? 'border-success/30 bg-success/10 text-success'
                  : published
                    ? 'border-warning/40 bg-warning/10 text-foreground'
                    : 'border-border text-muted-foreground',
              )}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  published && !needsUpdate
                    ? 'bg-success'
                    : published
                      ? 'bg-warning'
                      : 'bg-muted-foreground/60',
                )}
                aria-hidden
              />
              {statusLabel}
            </span>
          )}
        </div>

        {phase === 'loading' && (
          <div
            className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground"
            role="status"
          >
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {t('publishDialog.loading')}
          </div>
        )}

        {phase === 'error' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="max-w-sm text-sm text-muted-foreground">
              {t('publishDialog.loadFailed')}
            </p>
            <Button variant="outline" size="sm" onClick={onClose}>
              {t('common.close')}
            </Button>
          </div>
        )}

        {phase === 'ready' && server && form && (
          <>
            {/* Tabs (narrow screens) */}
            <div role="tablist" className="flex shrink-0 border-b border-border lg:hidden">
              {(['settings', 'preview'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={cn(
                    'relative h-10 flex-1 text-[13px] font-medium outline-none transition-colors focus-visible:bg-accent',
                    tab === id ? 'text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {t(id === 'settings' ? 'publishDialog.tabSettings' : 'publishDialog.tabPreview')}
                  {tab === id && (
                    <span
                      className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-foreground"
                      aria-hidden
                    />
                  )}
                </button>
              ))}
            </div>

            <div className="flex min-h-0 flex-1">
              {/* Settings */}
              <div
                className={cn(
                  'min-h-0 w-full overflow-y-auto lg:block lg:w-[25rem] lg:shrink-0 lg:border-e lg:border-border',
                  tab === 'settings' ? 'block' : 'hidden',
                )}
              >
                <div className="space-y-7 p-5">
                  {site?.isLegacy && site.isPublic && (
                    <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs leading-snug">
                      <AlertTriangle className="mt-px size-3.5 shrink-0 text-warning" aria-hidden />
                      {t('notebookSite.legacyNotice')}
                    </p>
                  )}

                  <section>
                    <SectionTitle>{t('publishDialog.themeTitle')}</SectionTitle>
                    <ThemePicker
                      value={form.theme}
                      onChange={(theme) => set('theme', theme)}
                      disabled={controlsDisabled}
                    />
                  </section>

                  <section>
                    <SectionTitle
                      hint={
                        <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                          {Array.from(form.description).length}/{SITE_DESCRIPTION_MAX}
                        </span>
                      }
                    >
                      {t('notebookSite.descriptionTitle')}
                      <span className="ms-1.5 font-normal normal-case tracking-normal">
                        · {t('publishDialog.optional')}
                      </span>
                    </SectionTitle>
                    <Textarea
                      value={form.description}
                      onChange={(e) => set('description', e.target.value)}
                      maxLength={SITE_DESCRIPTION_MAX}
                      rows={3}
                      dir="auto"
                      disabled={controlsDisabled || suggesting}
                      placeholder={t('notebookSite.descriptionPlaceholder')}
                      className="min-h-[4.75rem] resize-none text-[13px] leading-relaxed"
                      aria-label={t('notebookSite.descriptionTitle')}
                    />
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <Button
                        type="button"
                        variant="ai"
                        size="sm"
                        onClick={suggest}
                        disabled={suggesting || controlsDisabled || selectedCount === 0}
                        className="shrink-0"
                      >
                        {suggesting ? (
                          <Loader2 className="animate-spin" aria-hidden />
                        ) : (
                          <Wand2 aria-hidden />
                        )}
                        {suggesting
                          ? t('publishDialog.dekSuggesting')
                          : t('publishDialog.dekSuggest')}
                      </Button>
                    </div>
                  </section>

                  <section>
                    <SectionTitle>{t('notebookSite.notesTitle')}</SectionTitle>
                    <SiteNotePicker
                      items={form.items}
                      onChange={(items) => set('items', items)}
                      disabled={controlsDisabled}
                    />
                  </section>

                  <section>
                    <SectionTitle>{t('publishDialog.addressTitle')}</SectionTitle>
                    <SlugField
                      checkUrl={(slug) => `${endpoint}?checkSlug=${encodeURIComponent(slug)}`}
                      pathPrefix="/c/"
                      value={form.slug}
                      onChange={(slug) => set('slug', slug)}
                      onStatusChange={setSlugStatus}
                      currentSlug={server.site?.slug ?? null}
                      isPublished={published}
                      disabled={controlsDisabled}
                    />
                  </section>

                  <section>
                    <SectionTitle>{t('publishDialog.seoTitle')}</SectionTitle>
                    <SeoSection
                      toggleOnly
                      hintKeys={{
                        on: 'notebookSite.seoIndexableOn',
                        off: 'notebookSite.seoIndexableOff',
                      }}
                      indexable={form.indexable}
                      onIndexableChange={(v) => set('indexable', v)}
                      seoTitle=""
                      onSeoTitleChange={() => {}}
                      seoDescription=""
                      onSeoDescriptionChange={() => {}}
                      titlePlaceholder=""
                      descriptionPlaceholder=""
                      slug={form.slug}
                      disabled={controlsDisabled}
                    />
                  </section>
                </div>
              </div>

              {/* Preview */}
              {previewSrc && (
                <PreviewPane
                  src={previewSrc}
                  className={cn('min-w-0 flex-1 lg:flex', tab === 'preview' ? 'flex' : 'hidden')}
                />
              )}
            </div>

            {/* Footer */}
            <div className="shrink-0 border-t border-border bg-popover">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 border-b border-destructive/20 bg-destructive/8 px-5 py-2.5 text-[13px] text-destructive"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">{error}</span>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-5 py-3">
                <div className="min-w-0 flex-1 basis-60">
                  {published && publicUrl ? (
                    <div
                      className="flex items-center gap-1 rounded-md border border-border bg-muted/40 p-1"
                      dir="ltr"
                    >
                      <Globe className="mx-1.5 size-3.5 shrink-0 text-success" aria-hidden />
                      <span
                        className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground"
                        title={publicUrl}
                      >
                        {publicUrl}
                      </span>
                      <button
                        type="button"
                        onClick={copyLink}
                        className="inline-flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        {copied ? (
                          <Check className="size-3.5 text-success" aria-hidden />
                        ) : (
                          <Copy className="size-3.5" aria-hidden />
                        )}
                        <span className="hidden sm:inline">
                          {copied ? t('publishDialog.linkCopied') : t('publishDialog.copyLink')}
                        </span>
                        <span className="sr-only sm:hidden">{t('publishDialog.copyLink')}</span>
                      </button>
                      <a
                        href={publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <ExternalLink className="size-3.5" aria-hidden />
                        <span className="hidden sm:inline">{t('publishDialog.open')}</span>
                        <span className="sr-only sm:hidden">{t('publishDialog.open')}</span>
                      </a>
                    </div>
                  ) : (
                    <p className="text-xs leading-snug text-muted-foreground">
                      {selectedCount === 0
                        ? t('notebookSite.selectAtLeastOne')
                        : offlineWithSettings
                          ? t('notebookSite.footerOffline')
                          : t('notebookSite.footerDraft')}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  {confirmUnpublish ? (
                    <>
                      <span className="me-1 text-xs text-muted-foreground">
                        {t('notebookSite.unpublishConfirm')}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmUnpublish(false)}
                        disabled={busy !== null}
                      >
                        {t('common.cancel')}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={unpublish}
                        disabled={busy !== null}
                      >
                        {busy === 'unpublish' && <Loader2 className="animate-spin" aria-hidden />}
                        {t('publishDialog.unpublishConfirmYes')}
                      </Button>
                    </>
                  ) : published ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmUnpublish(true)}
                        disabled={controlsDisabled}
                      >
                        {t('publishDialog.unpublish')}
                      </Button>
                      {needsUpdate ? (
                        <Button size="sm" variant="ink" onClick={submit} disabled={!canSubmit}>
                          {busy === 'publish' ? (
                            <Loader2 className="animate-spin" aria-hidden />
                          ) : (
                            <RefreshCw aria-hidden />
                          )}
                          {busy === 'publish'
                            ? t('publishDialog.updating')
                            : t('notebookSite.updateSite')}
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" disabled>
                          <Check aria-hidden />
                          {t('publishDialog.upToDate')}
                        </Button>
                      )}
                    </>
                  ) : (
                    <Button size="sm" variant="ink" onClick={submit} disabled={!canSubmit}>
                      {busy === 'publish' ? (
                        <Loader2 className="animate-spin" aria-hidden />
                      ) : (
                        <Globe aria-hidden />
                      )}
                      {busy === 'publish'
                        ? t('publishDialog.publishing')
                        : t('notebookSite.publishBtn')}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
