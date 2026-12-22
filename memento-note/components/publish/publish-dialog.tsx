'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Clapperboard,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Newspaper,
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
import { META_LIMITS, type PublishedMeta } from '@/lib/publish/published-meta'
import type { NoteImage } from '@/lib/publish/note-images'
import { cn } from '@/lib/utils'
import { ThemePicker } from './theme-picker'
import { CoverPicker } from './cover-picker'
import { SlugField, slugIsUsable, type SlugStatus } from './slug-field'
import { SeoSection } from './seo-section'
import { PreviewPane } from './preview-pane'

/** What GET /api/notes/publish returns. */
interface ServerState {
  isPublic: boolean
  kind: 'article' | 'interactive' | null
  slug: string | null
  defaultSlug: string
  theme: ArticleTheme
  meta: PublishedMeta
  isStale: boolean
  isLive: boolean
  publishedAt: string | null
  images: NoteImage[]
  title: string
  excerpt: string
}

interface Form {
  theme: ArticleTheme
  dek: string
  cover: string
  slug: string
  indexable: boolean
  seoTitle: string
  seoDescription: string
}

export interface PublishStateChange {
  isPublic: boolean
  slug: string | null
  theme: ArticleTheme | null
}

interface PublishDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  noteId: string
  /** Saves pending edits; false = the note could not be saved (nothing is published from stale content). */
  ensureSaved: () => Promise<boolean>
  onPublishStateChange: (state: PublishStateChange) => void
  /** Discreet secondary route: publish as an interactive page (handled by the caller). */
  onOpenInteractive: () => void
  /** The AI article exists as a new note: the caller opens it. */
  onArticleCreated: (created: {
    noteId: string
    notebookId: string | null
    title: string | null
  }) => void
}

function formFromServer(s: ServerState): Form {
  const cover =
    s.meta.cover &&
    (s.meta.cover === 'auto' ||
      s.meta.cover === 'none' ||
      s.images.some((i) => i.src === s.meta.cover))
      ? s.meta.cover
      : 'auto'
  return {
    theme: s.theme,
    dek: s.meta.dek ?? '',
    cover,
    slug: s.slug ?? s.defaultSlug,
    indexable: s.meta.indexable === true,
    seoTitle: s.meta.seoTitle ?? '',
    seoDescription: s.meta.seoDescription ?? '',
  }
}

function metaFromForm(f: Form): PublishedMeta {
  return {
    ...(f.dek.trim() ? { dek: f.dek.trim() } : {}),
    ...(f.seoTitle.trim() ? { seoTitle: f.seoTitle.trim() } : {}),
    ...(f.seoDescription.trim() ? { seoDescription: f.seoDescription.trim() } : {}),
    cover: f.cover,
    indexable: f.indexable,
  }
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

export function PublishDialog({
  open,
  onOpenChange,
  noteId,
  ensureSaved,
  onPublishStateChange,
  onOpenInteractive,
  onArticleCreated,
}: PublishDialogProps) {
  const { t } = useLanguage()
  const { requestAiConsent } = useAiConsent()

  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [server, setServer] = useState<ServerState | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [slugStatus, setSlugStatus] = useState<SlugStatus>('idle')
  const [tab, setTab] = useState<'settings' | 'preview'>('settings')
  const [busy, setBusy] = useState<null | 'publish' | 'unpublish'>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmUnpublish, setConfirmUnpublish] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [writing, setWriting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [reloadNonce, setReloadNonce] = useState(0)
  const writingRef = useRef(false)
  writingRef.current = writing

  useEffect(() => {
    if (!open) return
    document.body.setAttribute('data-publish-dialog', '')
    return () => document.body.removeAttribute('data-publish-dialog')
  }, [open])

  const origin = typeof window !== 'undefined' ? window.location.origin : ''

  const load = useCallback(
    async (opts?: { keepForm?: boolean }) => {
      const res = await fetch(`/api/notes/publish?noteId=${encodeURIComponent(noteId)}`, {
        cache: 'no-store',
      })
      if (!res.ok) throw new Error('load')
      const data = (await res.json()) as ServerState
      setServer(data)
      if (!opts?.keepForm) setForm(formFromServer(data))
      return data
    },
    [noteId],
  )

  // On open: save pending edits, then read the publication state. The preview and the snapshot both read the saved note.
  useEffect(() => {
    if (!open) return
    let cancelled = false
    setPhase('loading')
    setError(null)
    setLoadError(null)
    setConfirmUnpublish(false)
    setTab('settings')
    ;(async () => {
      try {
        if (!(await ensureSaved())) {
          if (!cancelled) {
            setLoadError(t('publishDialog.saveFailed'))
            setPhase('error')
          }
          return
        }
        await load()
        if (!cancelled) {
          setReloadNonce((n) => n + 1)
          setPhase('ready')
        }
      } catch {
        if (!cancelled) {
          setLoadError(t('publishDialog.loadFailed'))
          setPhase('error')
        }
      }
    })()
    return () => {
      cancelled = true
    }
    // t is stable per language; ensureSaved/load identity changes must not reload the dialog
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, noteId])

  const previewSettings = useDebounced(
    form ? { theme: form.theme, dek: form.dek, cover: form.cover } : null,
    450,
  )
  const previewSrc = useMemo(() => {
    if (!previewSettings) return null
    const qs = new URLSearchParams({ theme: previewSettings.theme, cover: previewSettings.cover })
    if (previewSettings.dek.trim()) qs.set('dek', previewSettings.dek.trim())
    qs.set('r', String(reloadNonce))
    return `/publish-preview/${encodeURIComponent(noteId)}?${qs.toString()}`
  }, [previewSettings, noteId, reloadNonce])

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f))
    setError(null)
  }

  const published = Boolean(server?.isPublic && server.kind === 'article')
  const interactivePublished = server?.isPublic && server.kind === 'interactive'

  const settingsChanged = useMemo(() => {
    if (!server || !form) return false
    const base = formFromServer(server)
    return (Object.keys(base) as Array<keyof Form>).some((k) => {
      const a = base[k]
      const b = form[k]
      return typeof a === 'string' ? a.trim() !== (b as string).trim() : a !== b
    })
  }, [server, form])

  const needsUpdate = Boolean(
    published && server && (server.isStale || server.isLive || settingsChanged),
  )
  const publicUrl = server?.slug ? `${origin}/p/${server.slug}` : ''
  const slugOk = slugIsUsable(slugStatus)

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
    if (!form || busy || !slugOk) return
    setBusy('publish')
    setError(null)
    try {
      const wasPublished = published
      const res = await fetch('/api/notes/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noteId,
          action: 'publish',
          theme: form.theme,
          slug: form.slug,
          meta: metaFromForm(form),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.slug) {
        setError(failureText(res, data))
        return
      }
      const fresh = await load()
      setReloadNonce((n) => n + 1)
      onPublishStateChange({ isPublic: true, slug: fresh.slug, theme: fresh.theme })
      toast.success(
        wasPublished ? t('publishDialog.toastUpdated') : t('publishDialog.toastPublished'),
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
      const res = await fetch('/api/notes/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId, action: 'unpublish' }),
      })
      if (!res.ok) {
        setError(failureText(res, await res.json().catch(() => ({}))))
        return
      }
      const fresh = await load()
      setConfirmUnpublish(false)
      onPublishStateChange({ isPublic: false, slug: fresh.slug, theme: null })
      toast.success(t('publishDialog.toastUnpublished'))
    } catch {
      setError(t('general.error'))
    } finally {
      setBusy(null)
    }
  }

  const aiFailure = (res: Response, data: Record<string, unknown>): string => {
    if (data.errorKey === 'ai.wordCountMin' || data.errorKey === 'ai.wordCountMax') {
      return t(data.errorKey as string, (data.params ?? {}) as Record<string, string | number>)
    }
    return aiErrorMessage(data, t, { fallbackKey: 'ai.genericError' })
  }

  const suggest = async () => {
    if (!form || suggesting) return
    if (!(await requestAiConsent())) return
    setSuggesting(true)
    setError(null)
    try {
      const res = await fetch('/api/ai/publish-suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(aiFailure(res, data))
        return
      }
      setForm(
        (f) =>
          f && {
            ...f,
            dek:
              typeof data.dek === 'string' && data.dek ? data.dek.slice(0, META_LIMITS.dek) : f.dek,
            // the search-engine texts came with the same answer: fill them only where the author wrote nothing
            seoTitle: f.seoTitle.trim() ? f.seoTitle : (data.seoTitle ?? ''),
            seoDescription: f.seoDescription.trim()
              ? f.seoDescription
              : (data.seoDescription ?? ''),
          },
      )
      toast.success(t('publishDialog.dekSuggested'))
    } catch {
      toast.error(t('ai.genericError'))
    } finally {
      setSuggesting(false)
    }
  }

  const writeArticle = async () => {
    if (!form || writing) return
    if (!(await requestAiConsent())) return
    setWriting(true)
    setError(null)
    try {
      const res = await fetch('/api/ai/article-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId, theme: form.theme }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.noteId) {
        setError(aiFailure(res, data))
        return
      }
      writingRef.current = false
      onOpenChange(false)
      onArticleCreated({
        noteId: data.noteId,
        notebookId: data.notebookId ?? null,
        title: data.title ?? null,
      })
    } catch {
      setError(t('ai.genericError'))
    } finally {
      setWriting(false)
    }
  }

  const copyLink = async () => {
    if (!publicUrl) return
    if (await copyTextToClipboard(publicUrl)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  const handleOpenChange = (next: boolean) => {
    if (!next && writingRef.current) return
    onOpenChange(next)
  }

  const statusLabel = !server
    ? ''
    : interactivePublished
      ? t('publishDialog.statusInteractive')
      : !published
        ? t('publishDialog.statusDraft')
        : server.isLive
          ? t('publishDialog.statusLive')
          : server.isStale
            ? t('publishDialog.statusStale')
            : settingsChanged
              ? t('publishDialog.statusChanged')
              : t('publishDialog.statusOnline')

  const controlsDisabled = busy !== null || writing

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex h-[min(52rem,94dvh)] w-[min(78rem,96vw)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (writingRef.current) e.preventDefault()
        }}
        onEscapeKeyDown={(e) => {
          if (writingRef.current) e.preventDefault()
        }}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3.5 pe-12">
          <div className="min-w-0 flex-1">
            <DialogTitle className="font-serif text-xl font-normal">
              {t('publishDialog.title')}
            </DialogTitle>
            <DialogDescription className="mt-0.5 hidden text-xs sm:block">
              {t('publishDialog.description')}
            </DialogDescription>
          </div>
          {server && phase === 'ready' && (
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
            <p className="max-w-sm text-sm text-muted-foreground">{loadError}</p>
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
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
                  {interactivePublished && (
                    <p className="flex items-start gap-2 rounded-md border border-border bg-muted/50 px-3 py-2 text-xs leading-snug text-muted-foreground">
                      <Clapperboard className="mt-px size-3.5 shrink-0" aria-hidden />
                      {t('publishDialog.interactiveNotice')}
                    </p>
                  )}
                  {published && server.isLive && (
                    <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs leading-snug">
                      <AlertTriangle className="mt-px size-3.5 shrink-0 text-warning" aria-hidden />
                      {t('publishDialog.liveNotice')}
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
                          {Array.from(form.dek).length}/{META_LIMITS.dek}
                        </span>
                      }
                    >
                      {t('publishDialog.dekTitle')}
                      <span className="ms-1.5 font-normal normal-case tracking-normal">
                        · {t('publishDialog.optional')}
                      </span>
                    </SectionTitle>
                    <Textarea
                      value={form.dek}
                      onChange={(e) => set('dek', e.target.value)}
                      maxLength={META_LIMITS.dek}
                      rows={3}
                      disabled={controlsDisabled}
                      placeholder={t('publishDialog.dekPlaceholder')}
                      className="min-h-[4.75rem] resize-none text-[13px] leading-relaxed"
                      aria-label={t('publishDialog.dekTitle')}
                    />
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <Button
                        type="button"
                        variant="ai"
                        size="sm"
                        onClick={suggest}
                        disabled={suggesting || controlsDisabled}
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
                    <SectionTitle>{t('publishDialog.coverTitle')}</SectionTitle>
                    <CoverPicker
                      images={server.images}
                      value={form.cover}
                      onChange={(c) => set('cover', c)}
                      disabled={controlsDisabled}
                    />
                  </section>

                  <section>
                    <SectionTitle>{t('publishDialog.addressTitle')}</SectionTitle>
                    <SlugField
                      noteId={noteId}
                      value={form.slug}
                      onChange={(slug) => set('slug', slug)}
                      onStatusChange={setSlugStatus}
                      currentSlug={server.slug}
                      isPublished={published}
                      disabled={controlsDisabled}
                    />
                  </section>

                  <section>
                    <SectionTitle>{t('publishDialog.seoTitle')}</SectionTitle>
                    <SeoSection
                      indexable={form.indexable}
                      onIndexableChange={(v) => set('indexable', v)}
                      seoTitle={form.seoTitle}
                      onSeoTitleChange={(v) => set('seoTitle', v)}
                      seoDescription={form.seoDescription}
                      onSeoDescriptionChange={(v) => set('seoDescription', v)}
                      titlePlaceholder={server.title || t('publishDialog.untitled')}
                      descriptionPlaceholder={form.dek.trim() || server.excerpt}
                      slug={form.slug}
                      disabled={controlsDisabled}
                    />
                  </section>

                  <section className="rounded-lg border border-ai/20 bg-ai-soft/40 p-4">
                    <div className="flex items-center gap-2 text-[13px] font-medium">
                      <Newspaper className="size-4 text-ai" aria-hidden />
                      {t('publishDialog.aiArticleTitle')}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {t('publishDialog.aiArticleDesc')}
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <Button
                        type="button"
                        variant="ai"
                        size="sm"
                        onClick={writeArticle}
                        disabled={writing || busy !== null}
                      >
                        {writing ? (
                          <Loader2 className="animate-spin" aria-hidden />
                        ) : (
                          <Newspaper aria-hidden />
                        )}
                        {writing
                          ? t('publishDialog.aiArticleWorking')
                          : t('publishDialog.aiArticleAction')}
                      </Button>
                    </div>
                    {writing && (
                      <p
                        className="mt-2 text-[11px] leading-snug text-muted-foreground"
                        role="status"
                      >
                        {t('publishDialog.aiArticleWait')}
                      </p>
                    )}
                  </section>

                  <div className="border-t border-border pt-4">
                    <button
                      type="button"
                      onClick={onOpenInteractive}
                      disabled={controlsDisabled}
                      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 outline-none transition-colors hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline disabled:opacity-50"
                    >
                      <Clapperboard className="size-3.5" aria-hidden />
                      {t('publishDialog.interactiveLink')}
                    </button>
                  </div>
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
                      {t('publishDialog.footerDraft')}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  {confirmUnpublish ? (
                    <>
                      <span className="me-1 text-xs text-muted-foreground">
                        {t('publishDialog.unpublishConfirm')}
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
                        <Button
                          size="sm"
                          variant="ink"
                          onClick={submit}
                          disabled={controlsDisabled || !slugOk}
                        >
                          {busy === 'publish' ? (
                            <Loader2 className="animate-spin" aria-hidden />
                          ) : (
                            <RefreshCw aria-hidden />
                          )}
                          {busy === 'publish'
                            ? t('publishDialog.updating')
                            : t('publishDialog.update')}
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" disabled>
                          <Check aria-hidden />
                          {t('publishDialog.upToDate')}
                        </Button>
                      )}
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="ink"
                      onClick={submit}
                      disabled={controlsDisabled || !slugOk}
                    >
                      {busy === 'publish' ? (
                        <Loader2 className="animate-spin" aria-hidden />
                      ) : (
                        <Globe aria-hidden />
                      )}
                      {busy === 'publish'
                        ? t('publishDialog.publishing')
                        : t('publishDialog.publish')}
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
