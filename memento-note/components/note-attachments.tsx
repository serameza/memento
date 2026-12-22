'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useLanguage } from '@/lib/i18n'
import {
  FileText,
  FileSpreadsheet,
  Presentation,
  Download,
  Loader2,
  MessageSquare,
  Trash2,
  Plus,
  RotateCw,
  Sparkles,
} from 'lucide-react'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { toast } from 'sonner'
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENT_SIZE,
  attachmentLabel,
  isPdfFileName,
  resolveAttachmentKind,
} from '@/lib/attachments/file-types'

interface Attachment {
  id: string
  fileName: string
  fileSize: number
  mimeType: string
  status: 'pending' | 'processing' | 'ready' | 'failed'
  pageCount: number | null
  error: string | null
  createdAt: string
}

interface NoteAttachmentsProps {
  noteId: string
  onOpenDocQA: (attachment: Attachment) => void
  onCountChange?: (count: number) => void
  triggerUpload?: number
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function FileTypeIcon({ fileName, className }: { fileName: string; className: string }) {
  const label = attachmentLabel(fileName)
  if (label === 'XLSX' || label === 'CSV')
    return <FileSpreadsheet className={className} aria-hidden />
  if (label === 'PPTX') return <Presentation className={className} aria-hidden />
  return <FileText className={className} aria-hidden />
}

export function NoteAttachments({
  noteId,
  onOpenDocQA,
  onCountChange,
  triggerUpload,
}: NoteAttachmentsProps) {
  const { t } = useLanguage()
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(true)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const sectionRef = useRef<HTMLDivElement>(null)
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const { hasAiConsent, requestAiConsent } = useAiConsent()
  const [indexing, setIndexing] = useState<string | null>(null)

  const fetchAttachments = useCallback(async () => {
    try {
      const res = await fetch(`/api/notes/${noteId}/attachments`)
      if (res.ok) {
        const data = await res.json()
        const list = data.data || []
        setAttachments(list)
        onCountChange?.(list.length)
        return list
      }
    } catch {
      // keep the current list if the request fails
    }
    return []
  }, [noteId])

  useEffect(() => {
    fetchAttachments().finally(() => setLoading(false))
  }, [fetchAttachments])

  useEffect(() => {
    onCountChange?.(attachments.length)
  }, [attachments.length, onCountChange])

  useEffect(() => {
    // Without AI consent a pending file never moves: no point polling for it.
    const hasPending = attachments.some(
      (a) => a.status === 'processing' || (a.status === 'pending' && hasAiConsent),
    )
    if (hasPending) {
      pollingRef.current = setInterval(fetchAttachments, 3000)
    } else if (pollingRef.current) {
      clearInterval(pollingRef.current)
      pollingRef.current = null
    }
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current)
    }
  }, [attachments, fetchAttachments, hasAiConsent])

  const lastTriggerRef = useRef(0)

  useEffect(() => {
    if (triggerUpload && triggerUpload > lastTriggerRef.current) {
      lastTriggerRef.current = triggerUpload
      if (attachments.length > 0) {
        sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      fileInputRef.current?.click()
    }
  }, [triggerUpload, attachments.length])

  /** Index a file uploaded before AI consent (asks for consent first) or retry a failed one. */
  const indexAttachment = async (id: string) => {
    if (indexing) return
    if (!hasAiConsent && !(await requestAiConsent())) return
    setIndexing(id)
    try {
      const res = await fetch(`/api/notes/${noteId}/attachments/${id}`, { method: 'POST' })
      if (!res.ok) throw new Error(String(res.status))
      setAttachments((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: 'pending', error: null } : a)),
      )
      await fetchAttachments()
    } catch {
      toast.error(t('attachments.indexFailed'))
    } finally {
      setIndexing(null)
    }
  }

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!resolveAttachmentKind(file.name, file.type)) {
      toast.error(t('attachments.unsupportedType'))
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    if (file.size > MAX_ATTACHMENT_SIZE) {
      toast.error(t('attachments.maxSize'))
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch(`/api/notes/${noteId}/attachments`, {
        method: 'POST',
        body: formData,
      })
      if (res.ok) {
        const data = await res.json()
        setAttachments((prev) => [data.data, ...prev])
        toast.success(t('attachments.uploaded'))
        await fetchAttachments()
        setTimeout(() => {
          sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 200)
      } else {
        const err = await res.json()
        toast.error(err.error || t('attachments.uploadFailed'))
      }
    } catch {
      toast.error(t('attachments.uploadError'))
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleDelete = async (attachmentId: string) => {
    try {
      const res = await fetch(`/api/notes/${noteId}/attachments/${attachmentId}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        setAttachments((prev) => prev.filter((a) => a.id !== attachmentId))
        toast.success(t('attachments.deleted'))
      }
    } catch {
      // the attachment stays listed, so the user can retry
    }
  }

  const downloadUrl = (id: string) => `/api/notes/${noteId}/attachments/${id}?download=true`

  /** "DOCX · 120 KB · 12 slides" */
  const metaLine = (att: Attachment) => {
    const label = attachmentLabel(att.fileName)
    let count = ''
    if (att.pageCount) {
      const key = label === 'PPTX' ? 'slidesCount' : label === 'XLSX' ? 'sheetsCount' : 'pagesCount'
      count = ` · ${t(`attachments.${key}`, { count: att.pageCount })}`
    }
    return `${label} · ${formatFileSize(att.fileSize)}${count}`
  }

  if (loading) return null

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept={ATTACHMENT_ACCEPT}
        className="hidden"
        onChange={handleUpload}
      />

      {attachments.length > 0 && (
        <div ref={sectionRef} className="border-t border-border pt-6">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-medium text-muted-foreground">{t('attachments.title')}</h4>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t('attachments.title')}
              title={t('attachments.title')}
            >
              <Plus className="size-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="group relative overflow-hidden rounded-lg border border-border bg-background transition-colors duration-150 hover:bg-accent/50"
              >
                <button
                  onClick={() => handleDelete(att.id)}
                  className="absolute end-2 top-2 z-10 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                  title={t('attachments.remove')}
                  aria-label={t('attachments.remove')}
                >
                  <Trash2 className="size-3.5" />
                </button>

                {(att.status === 'pending' || att.status === 'processing') && (
                  <div className="p-3">
                    <div className="mb-2 flex items-center gap-2.5">
                      <FileTypeIcon
                        fileName={att.fileName}
                        className="size-5 shrink-0 text-muted-foreground"
                      />
                      <div className="min-w-0 flex-1 pe-6">
                        <p className="truncate text-[13px] font-medium">{att.fileName}</p>
                        <p className="text-xs text-muted-foreground">
                          {attachmentLabel(att.fileName)} · {formatFileSize(att.fileSize)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 px-1">
                      {att.status === 'pending' && !hasAiConsent ? (
                        <button
                          type="button"
                          onClick={() => indexAttachment(att.id)}
                          disabled={indexing === att.id}
                          title={t('attachments.notIndexedHint')}
                          className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                        >
                          <Sparkles className="size-3 text-ai" aria-hidden />
                          {t('attachments.makeSearchable')}
                        </button>
                      ) : (
                        <>
                          <Loader2 className="size-3 animate-spin text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">
                            {t('attachments.analyzing')}
                          </span>
                          {att.status === 'pending' &&
                            Date.now() - new Date(att.createdAt).getTime() > 60_000 && (
                              <button
                                type="button"
                                onClick={() => indexAttachment(att.id)}
                                disabled={indexing === att.id}
                                title={t('attachments.retryIndex')}
                                aria-label={t('attachments.retryIndex')}
                                className="inline-flex size-5 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                              >
                                <RotateCw className="size-3" aria-hidden />
                              </button>
                            )}
                        </>
                      )}
                      {!isPdfFileName(att.fileName) && (
                        <a
                          href={downloadUrl(att.id)}
                          download={att.fileName}
                          className="ms-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Download className="size-3" aria-hidden />
                          {t('attachments.download')}
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {att.status === 'ready' && isPdfFileName(att.fileName) && (
                  <button onClick={() => onOpenDocQA(att)} className="w-full p-3 text-start">
                    <div className="mb-2 flex items-center gap-2.5">
                      <FileTypeIcon
                        fileName={att.fileName}
                        className="size-5 shrink-0 text-muted-foreground"
                      />
                      <div className="min-w-0 flex-1 pe-6">
                        <p className="truncate text-[13px] font-medium">{att.fileName}</p>
                        <p className="text-xs text-muted-foreground">{metaLine(att)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 px-1">
                      <MessageSquare className="size-3 text-ai" />
                      <span className="text-xs font-medium text-ai">
                        {t('attachments.askQuestions')}
                      </span>
                    </div>
                  </button>
                )}

                {att.status === 'ready' && !isPdfFileName(att.fileName) && (
                  <div className="p-3">
                    <a
                      href={downloadUrl(att.id)}
                      download={att.fileName}
                      title={t('attachments.download')}
                      className="mb-2 flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <FileTypeIcon
                        fileName={att.fileName}
                        className="size-5 shrink-0 text-muted-foreground"
                      />
                      <div className="min-w-0 flex-1 pe-6">
                        <p className="truncate text-[13px] font-medium">{att.fileName}</p>
                        <p className="text-xs text-muted-foreground">{metaLine(att)}</p>
                      </div>
                    </a>
                    <div className="flex items-center gap-2 px-1">
                      <button
                        onClick={() => onOpenDocQA(att)}
                        className="inline-flex items-center gap-2 rounded-md text-xs font-medium text-ai focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <MessageSquare className="size-3" aria-hidden />
                        {t('attachments.askQuestions')}
                      </button>
                      <a
                        href={downloadUrl(att.id)}
                        download={att.fileName}
                        className="ms-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Download className="size-3" aria-hidden />
                        {t('attachments.download')}
                      </a>
                    </div>
                  </div>
                )}

                {att.status === 'failed' && (
                  <div className="p-3">
                    <div className="mb-2 flex items-center gap-2.5">
                      <FileTypeIcon
                        fileName={att.fileName}
                        className="size-5 shrink-0 text-destructive"
                      />
                      <div className="min-w-0 flex-1 pe-6">
                        <p className="truncate text-[13px] font-medium">{att.fileName}</p>
                        <p className="text-xs text-destructive">
                          {att.error || t('attachments.processingFailed')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center px-1">
                      <button
                        type="button"
                        onClick={() => indexAttachment(att.id)}
                        disabled={indexing === att.id}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                      >
                        <RotateCw className="size-3" aria-hidden />
                        {t('attachments.retryIndex')}
                      </button>
                      {!isPdfFileName(att.fileName) && (
                        <a
                          href={downloadUrl(att.id)}
                          download={att.fileName}
                          className="ms-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Download className="size-3" aria-hidden />
                          {t('attachments.download')}
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {uploading && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground pt-4">
          <Loader2 size={14} className="animate-spin" />
          <span>{t('attachments.uploading')}</span>
        </div>
      )}
    </>
  )
}
