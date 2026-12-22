'use client'

import { useState, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { createShareRequest, removeCollaborator, getNoteCollaborators } from '@/app/actions/notes'
import { toast } from 'sonner'
import { X, UserPlus, Users, Mail, Trash2, Loader2, Share2, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n'

interface Collaborator {
  id: string
  name: string | null
  email: string | null
  image: string | null
}

interface NoteShareDialogProps {
  noteId: string
  onClose: () => void
}

export function NoteShareDialog({ noteId, onClose }: NoteShareDialogProps) {
  const { t } = useLanguage()
  const [email, setEmail] = useState('')
  const [permission, setPermission] = useState<'view' | 'edit'>('view')
  const [collaborators, setCollaborators] = useState<Collaborator[]>([])
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    // Close on Escape
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const loadCollaborators = useCallback(async () => {
    try {
      const list = await getNoteCollaborators(noteId)
      setCollaborators(list as Collaborator[])
    } catch {
      // owner-only view — silently ignore
    } finally {
      setLoading(false)
    }
  }, [noteId])

  useEffect(() => {
    loadCollaborators()
  }, [loadCollaborators])

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = email.trim()
    if (!trimmed) return
    setSending(true)
    try {
      await createShareRequest(noteId, trimmed, permission)
      setSent(true)
      setEmail('')
      toast.success(t('collaboration.toastInviteSentTo', { email: trimmed }))
      setTimeout(() => setSent(false), 2000)
      loadCollaborators()
    } catch (err: any) {
      const msg = err?.message || t('collaboration.toastSharingError')
      if (msg.includes('not found')) toast.error(t('collaboration.toastEmailNotFound'))
      else if (msg.includes('already shared'))
        toast.error(t('collaboration.toastAlreadySharedUser'))
      else toast.error(msg)
    } finally {
      setSending(false)
    }
  }

  const handleRemove = async (collaboratorId: string, collaboratorEmail: string | null) => {
    setRemovingId(collaboratorId)
    try {
      await removeCollaborator(noteId, collaboratorId)
      setCollaborators((prev) => prev.filter((c) => c.id !== collaboratorId))
      toast.success(
        t('collaboration.toastAccessRemoved', {
          target: collaboratorEmail || t('collaboration.toastUserFallback'),
        }),
      )
    } catch {
      toast.error(t('collaboration.toastRemoveAccessFailed'))
    } finally {
      setRemovingId(null)
    }
  }

  if (!mounted) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="bg-card rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden border border-border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-border flex items-start justify-between">
          <div className="flex items-center gap-2">
            <Share2 size={15} className="text-brand-accent" />
            <h2 className="text-sm font-bold text-foreground tracking-tight">
              {t('collaboration.shareCompactTitle')}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label={t('common.close')}
            title={t('common.close')}
            className="text-muted-foreground hover:text-foreground"
          >
            <X size={15} className="size-[15px]" />
          </Button>
        </div>

        {/* Invite form */}
        <form onSubmit={handleInvite} className="px-6 py-5 space-y-3">
          <label className="text-xs font-bold text-foreground/40">
            {t('collaboration.inviteByEmailLabel')}
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Mail
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground/30"
              />
              <input
                type="email"
                placeholder="email@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
                className="w-full pl-9 pr-3 py-2.5 text-[13px] rounded-xl border border-input bg-transparent outline-none focus:ring-2 ring-brand-accent/30 focus:border-brand-accent transition-all placeholder:text-foreground/30"
              />
            </div>
            {/* Permission toggle */}
            <div className="flex rounded-xl border border-input overflow-hidden shrink-0">
              {(['view', 'edit'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPermission(p)}
                  className={cn(
                    'px-3 py-2 text-xs font-bold tracking-wide transition-colors',
                    permission === p
                      ? 'bg-brand-accent text-brand-accent-foreground'
                      : 'text-foreground/50 hover:bg-accent',
                  )}
                >
                  {p === 'view'
                    ? t('collaboration.accessReadCompact')
                    : t('collaboration.accessEditCompact')}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={sending || !email.trim()}
            className={cn(
              'w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all',
              sending || !email.trim()
                ? 'bg-muted text-foreground/30 cursor-not-allowed'
                : sent
                  ? 'bg-success text-success-foreground'
                  : 'bg-brand-accent text-brand-accent-foreground hover:opacity-90 shadow-sm shadow-brand-accent/30',
            )}
          >
            {sending ? (
              <Loader2 size={13} className="animate-spin" />
            ) : sent ? (
              <>
                <Check size={13} /> {t('collaboration.invitationSentBadge')}
              </>
            ) : (
              <>
                <UserPlus size={13} /> {t('collaboration.sendInvitation')}
              </>
            )}
          </button>
        </form>

        {/* Collaborators list */}
        <div className="px-6 pb-6 space-y-3">
          <div className="flex items-center gap-2">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs font-bold text-foreground/30 flex items-center gap-1.5">
              <Users size={10} /> {t('collaboration.sharedAccessLabel')}
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>

          {loading ? (
            <div className="flex justify-center py-4">
              <Loader2 size={16} className="animate-spin text-foreground/30" />
            </div>
          ) : collaborators.length === 0 ? (
            <p className="text-center text-xs text-foreground/30 py-4">
              {t('collaboration.noCollaboratorsEmpty')}
            </p>
          ) : (
            <ul className="space-y-2">
              {collaborators.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-subtle border border-border"
                >
                  <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center shrink-0 overflow-hidden">
                    {c.image ? (
                      <img
                        src={c.image}
                        alt={c.name || ''}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-muted-foreground">
                        {(c.name || c.email || '?')[0].toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-semibold text-foreground truncate">
                      {c.name || t('collaboration.userFallback')}
                    </p>
                    <p className="text-xs text-foreground/40 truncate">{c.email}</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleRemove(c.id, c.email)}
                    disabled={removingId === c.id}
                    className="text-foreground/30 hover:text-destructive hover:bg-destructive/10"
                    title={t('collaboration.removeAccessTitle')}
                    aria-label={t('collaboration.removeAccessTitle')}
                  >
                    {removingId === c.id ? (
                      <Loader2 size={13} className="size-[13px] animate-spin" />
                    ) : (
                      <Trash2 size={13} className="size-[13px]" />
                    )}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
