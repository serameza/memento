'use client'

import React, { useState, useTransition, useEffect, useRef, useCallback } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { UserPlus, Check, AlertCircle, Globe, Lock, Copy } from 'lucide-react'
import { createBrainstormShare } from '@/app/actions/brainstorm'
import { useUpdateBrainstormSettings } from '@/hooks/use-brainstorm'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'

interface BrainstormShareDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: string
  seedIdea: string
  isPublic?: boolean
  guestCanEdit?: boolean
}

interface UserResult {
  id: string
  name: string | null
  email: string
  image: string | null
}

const FEEDBACK_BY_MESSAGE: Record<string, { key: string; type: 'success' | 'info' }> = {
  invited: { key: 'brainstorm.feedbackInviteSent', type: 'success' },
  re_invited: { key: 'brainstorm.feedbackInviteResent', type: 'success' },
  already_shared: {
    key: 'brainstorm.feedbackAlreadyShared',
    type: 'info',
  },
  already_pending: {
    key: 'brainstorm.feedbackAlreadyPending',
    type: 'info',
  },
}

export function BrainstormShareDialog({
  open,
  onOpenChange,
  sessionId,
  seedIdea,
  isPublic = false,
  guestCanEdit = false,
}: BrainstormShareDialogProps) {
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<UserResult[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [feedback, setFeedback] = useState<{
    text: string
    type: 'success' | 'error' | 'info'
  } | null>(null)
  const [isPending, startTransition] = useTransition()
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const [publicEnabled, setPublicEnabled] = useState(isPublic)
  const [guestEditEnabled, setGuestEditEnabled] = useState(guestCanEdit)
  const [linkCopied, setLinkCopied] = useState(false)
  const updateSettings = useUpdateBrainstormSettings(sessionId)

  useEffect(() => {
    setPublicEnabled(isPublic)
    setGuestEditEnabled(guestCanEdit)
  }, [isPublic, guestCanEdit])

  useEffect(() => {
    if (!open) {
      setQuery('')
      setResults([])
      setShowDropdown(false)
      setFeedback(null)
    }
  }, [open])

  const searchUsers = useCallback(async (q: string) => {
    if (q.length < 2) {
      setResults([])
      setShowDropdown(false)
      return
    }
    try {
      const res = await fetch(`/api/users/search?q=${encodeURIComponent(q)}`)
      const data = await res.json()
      setResults(data.users || [])
      setShowDropdown(data.users?.length > 0)
    } catch {
      setResults([])
    }
  }, [])

  const handleInputChange = (value: string) => {
    setQuery(value)
    setFeedback(null)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => searchUsers(value), 200)
  }

  const selectUser = (user: UserResult) => {
    setQuery(user.email)
    setShowDropdown(false)
    setResults([])
  }

  const handleShare = (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return
    setShowDropdown(false)
    setFeedback(null)
    startTransition(async () => {
      try {
        const result = await createBrainstormShare(sessionId, query.trim())
        if (result.message && FEEDBACK_BY_MESSAGE[result.message]) {
          const m = FEEDBACK_BY_MESSAGE[result.message]
          setFeedback({ text: t(m.key), type: m.type })
        } else {
          setFeedback({ text: t('brainstorm.feedbackInviteSent'), type: 'success' })
        }
        if (result.message === 'invited' || result.message === 're_invited') {
          setQuery('')
        }
      } catch (err: any) {
        setFeedback({ text: err.message || t('brainstorm.feedbackGenericError'), type: 'error' })
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-[26px] font-normal leading-tight tracking-[-0.015em] text-foreground">
            {t('brainstorm.shareDialogTitle')}
          </DialogTitle>
          <DialogDescription className="truncate font-serif text-[15px] italic text-muted-foreground">
            {seedIdea.length > 60 ? seedIdea.substring(0, 60) + '…' : seedIdea}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleShare} className="space-y-3 mt-2">
          <div className="relative" ref={dropdownRef}>
            <label
              htmlFor="brainstorm-share-query"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              {t('brainstorm.shareSearchLabel')}
            </label>
            <input
              id="brainstorm-share-query"
              type="text"
              value={query}
              onChange={(e) => handleInputChange(e.target.value)}
              onFocus={() => results.length > 0 && setShowDropdown(true)}
              onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
              placeholder={t('brainstorm.shareNameOrEmailPlaceholder')}
              className="h-10 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground outline-none transition-colors duration-150 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
              autoFocus
            />

            {showDropdown && results.length > 0 && (
              <div className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-border bg-popover p-1 shadow-warm">
                {results.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault()
                      selectUser(user)
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-start transition-colors hover:bg-accent"
                  >
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                      {(user.name || user.email).charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">
                        {user.name || t('brainstorm.unnamedPerson')}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-1.5 px-1 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'text-success'
                  : feedback.type === 'error'
                    ? 'text-destructive'
                    : 'text-warning'
              }`}
            >
              {feedback.type === 'success' ? <Check size={12} /> : <AlertCircle size={12} />}
              {feedback.text}
            </div>
          )}

          <Button
            type="submit"
            variant="ink"
            disabled={!query.trim() || isPending}
            className="h-9 w-full"
          >
            <UserPlus className="size-3.5" />
            {isPending ? t('brainstorm.shareSubmitting') : t('brainstorm.shareSubmit')}
          </Button>
        </form>

        <p className="text-xs text-muted-foreground">{t('brainstorm.shareFooterHint')}</p>

        <div className="mt-2 rounded-[14px] border border-border bg-surface-subtle p-4">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="brainstorm-share-public"
              className="flex items-center gap-2 text-[13px] font-medium text-foreground"
            >
              {publicEnabled ? (
                <Globe className="size-3.5 text-muted-foreground" />
              ) : (
                <Lock className="size-3.5 text-muted-foreground" />
              )}
              {t('brainstorm.sharePublicLink')}
            </label>
            <Switch
              id="brainstorm-share-public"
              checked={publicEnabled}
              onCheckedChange={() => {
                const next = !publicEnabled
                setPublicEnabled(next)
                if (!next) setGuestEditEnabled(false)
                updateSettings.mutate({
                  isPublic: next,
                  guestCanEdit: next ? guestEditEnabled : false,
                })
              }}
            />
          </div>

          {publicEnabled && (
            <>
              <div className="mt-3 mb-3 flex items-center gap-2">
                <input
                  readOnly
                  value={`${typeof window !== 'undefined' ? window.location.origin : ''}/brainstorm?session=${sessionId}`}
                  aria-label={t('brainstorm.sharePublicLink')}
                  className="h-8 min-w-0 flex-1 truncate rounded-full border border-border bg-background px-3 font-mono text-xs text-muted-foreground outline-none"
                />
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `${window.location.origin}/brainstorm?session=${sessionId}`,
                    )
                    setLinkCopied(true)
                    setTimeout(() => setLinkCopied(false), 2000)
                  }}
                  aria-label={t('brainstorm.linkCopied')}
                  title={t('brainstorm.linkCopied')}
                  type="button"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {linkCopied ? (
                    <Check className="size-3.5 text-success" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="brainstorm-share-guest-edit"
                  className="text-[13px] text-muted-foreground"
                >
                  {t('brainstorm.shareGuestsCanEdit')}
                </label>
                <Switch
                  id="brainstorm-share-guest-edit"
                  checked={guestEditEnabled}
                  onCheckedChange={() => {
                    const next = !guestEditEnabled
                    setGuestEditEnabled(next)
                    updateSettings.mutate({ guestCanEdit: next })
                  }}
                />
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
