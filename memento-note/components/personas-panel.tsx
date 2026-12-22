'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  Wrench,
  TrendingUp,
  Users,
  ThumbsDown,
  Sun,
  Loader2,
  ChevronDown,
  ChevronUp,
  X,
  Copy,
  CheckCircle,
  Sparkles,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { MarkdownContent } from '@/components/markdown-content'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { useLanguage } from '@/lib/i18n'
import { toast } from 'sonner'

// ── Personas definition ──────────────────────────────────────────────────────

const PERSONAS = [
  {
    id: 'engineer',
    labelKey: 'personas.engineer.label',
    sublabelKey: 'personas.engineer.sublabel',
    icon: Wrench,
    color: 'text-brand-accent',
    bg: 'bg-brand-accent/10',
    border: 'border-brand-accent/25',
    hoverBorder: 'hover:border-brand-accent/60',
    activeBg: 'bg-brand-accent',
  },
  {
    id: 'financial',
    labelKey: 'personas.financial.label',
    sublabelKey: 'personas.financial.sublabel',
    icon: TrendingUp,
    color: 'text-success',
    bg: 'bg-success/10',
    border: 'border-success/25',
    hoverBorder: 'hover:border-success/60',
    activeBg: 'bg-success',
  },
  {
    id: 'customer',
    labelKey: 'personas.customer.label',
    sublabelKey: 'personas.customer.sublabel',
    icon: Users,
    color: 'text-ai',
    bg: 'bg-ai',
    border: 'border-ai',
    hoverBorder: 'hover:border-ai/60',
    activeBg: 'bg-ai',
  },
  {
    id: 'skeptic',
    labelKey: 'personas.skeptic.label',
    sublabelKey: 'personas.skeptic.sublabel',
    icon: ThumbsDown,
    color: 'text-destructive',
    bg: 'bg-destructive/10',
    border: 'border-destructive/25',
    hoverBorder: 'hover:border-destructive/60',
    activeBg: 'bg-destructive',
  },
  {
    id: 'optimist',
    labelKey: 'personas.optimist.label',
    sublabelKey: 'personas.optimist.sublabel',
    icon: Sun,
    color: 'text-warning',
    bg: 'bg-warning/10',
    border: 'border-warning/25',
    hoverBorder: 'hover:border-warning/60',
    activeBg: 'bg-warning',
  },
] as const

type PersonaId = (typeof PERSONAS)[number]['id']

interface PersonaResult {
  personaId: PersonaId
  personaLabel: string
  analysis: string
}

interface PersonasPanelProps {
  noteTitle?: string
  noteContent?: string
}

// ── Component ─────────────────────────────────────────────────────────────────

export function PersonasPanel({ noteTitle, noteContent }: PersonasPanelProps) {
  const { requestAiConsent } = useAiConsent()
  const { t } = useLanguage()
  const [loadingId, setLoadingId] = useState<PersonaId | null>(null)
  const [results, setResults] = useState<Map<PersonaId, PersonaResult>>(new Map())
  const [expanded, setExpanded] = useState<PersonaId | null>(null)
  const [copied, setCopied] = useState<PersonaId | null>(null)

  const handlePersona = async (personaId: PersonaId, options?: { regenerate?: boolean }) => {
    if (loadingId) return

    if (!options?.regenerate) {
      // Toggle off if already showing
      if (expanded === personaId && results.has(personaId)) {
        setExpanded(null)
        return
      }

      // If we already have the result, just expand it
      if (results.has(personaId)) {
        setExpanded(personaId)
        return
      }
    }

    if (
      !noteContent ||
      noteContent
        .replace(/<[^>]+>/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean).length < 5
    ) {
      toast.info(t('personas.contentTooShort'))
      return
    }

    const consented = await requestAiConsent()
    if (!consented) return

    setLoadingId(personaId)
    try {
      const res = await fetch('/api/ai/personas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: noteContent, title: noteTitle, personaId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (res.status === 403 && data.code === 'ai_consent_required') {
          toast.error(t('consent.ai.requiredToast'))
        } else {
          toast.error(data.errorKey ? t(data.errorKey) : t('general.error'))
        }
        return
      }
      setResults((prev) => new Map(prev).set(personaId, data))
      setExpanded(personaId)
    } catch (err) {
      console.error('[PersonasPanel] Failed to generate:', err)
      toast.error(t('general.error'))
    } finally {
      setLoadingId(null)
    }
  }

  const handleCopy = (personaId: PersonaId) => {
    const result = results.get(personaId)
    if (!result) return
    navigator.clipboard.writeText(result.analysis).catch(() => {})
    setCopied(personaId)
    setTimeout(() => setCopied(null), 2000)
  }

  const handleClear = (personaId: PersonaId) => {
    setResults((prev) => {
      const next = new Map(prev)
      next.delete(personaId)
      return next
    })
    if (expanded === personaId) setExpanded(null)
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-border/40" />
        <h4 className="text-xs font-bold text-concrete whitespace-nowrap flex items-center gap-1.5">
          <Sparkles size={10} className="text-brand-accent" />
          {t('personas.title')}
        </h4>
        <div className="h-px flex-1 bg-border/40" />
      </div>

      <p className="text-xs text-concrete/60 leading-relaxed text-center px-2">
        {t('personas.description')}
      </p>

      {/* Persona buttons */}
      <div className="space-y-2">
        {PERSONAS.map((persona) => {
          const Icon = persona.icon
          const isLoading = loadingId === persona.id
          const hasResult = results.has(persona.id)
          const isExpanded = expanded === persona.id
          const result = results.get(persona.id)

          return (
            <div key={persona.id} className="rounded-xl overflow-hidden border border-border/60">
              {/* Persona row */}
              <button
                type="button"
                onClick={() => handlePersona(persona.id)}
                disabled={!!loadingId && !isLoading}
                className={cn(
                  'w-full flex items-center gap-3 p-3.5 transition-all text-left group',
                  hasResult
                    ? cn(persona.bg, persona.border, 'border-b')
                    : 'bg-white/50 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10',
                  isLoading && 'animate-pulse',
                  !!loadingId && !isLoading && 'opacity-40 cursor-not-allowed',
                )}
              >
                <div
                  className={cn(
                    'p-2 rounded-lg shrink-0 transition-colors',
                    hasResult
                      ? cn(persona.bg, 'border', persona.border)
                      : 'bg-muted dark:bg-white/10',
                    !hasResult && `group-hover:${persona.activeBg} group-hover:text-white`,
                    persona.color,
                  )}
                >
                  {isLoading ? <Loader2 size={14} className="animate-spin" /> : <Icon size={14} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={cn('text-xs font-bold text-ink', hasResult && persona.color)}>
                      {t(persona.labelKey)}
                    </span>
                    {hasResult && (
                      <span
                        className={cn(
                          'text-xs font-bold px-1.5 py-0.5 rounded-full',
                          persona.bg,
                          persona.color,
                        )}
                      >
                        {t('personas.ready')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-concrete/60">{t(persona.sublabelKey)}</p>
                </div>
                {hasResult ? (
                  isExpanded ? (
                    <ChevronUp size={14} className="text-concrete shrink-0" />
                  ) : (
                    <ChevronDown size={14} className="text-concrete shrink-0" />
                  )
                ) : null}
              </button>

              {/* Expanded result */}
              <AnimatePresence>
                {isExpanded && result && (
                  <motion.div
                    key="result"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className={cn('p-4 space-y-3', persona.bg)}>
                      <div className="text-xs leading-relaxed text-ink/80">
                        <MarkdownContent content={result.analysis} />
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(persona.id)}
                          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-black/20 border border-border/40 text-xs font-bold text-concrete hover:text-ink transition-all"
                        >
                          {copied === persona.id ? (
                            <>
                              <CheckCircle size={10} className={persona.color} /> {t('ai.copied')}
                            </>
                          ) : (
                            <>
                              <Copy size={10} /> {t('ai.copy')}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleClear(persona.id)}
                          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-black/20 border border-border/40 text-xs font-bold text-concrete hover:text-destructive transition-all"
                        >
                          <X size={10} /> {t('general.clear')}
                        </button>
                        <button
                          type="button"
                          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border/40 bg-white/70 dark:bg-black/20 text-xs font-bold text-concrete hover:text-ink transition-all"
                          title={t('ai.autoLabels.regenerate')}
                          onClick={(e) => {
                            e.stopPropagation()
                            void handlePersona(persona.id, { regenerate: true })
                          }}
                        >
                          ↺ {t('ai.autoLabels.regenerate')}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </div>
  )
}
