'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { AIChat } from '@/components/ai-chat'
import {
  markAssistantMounted,
  OPEN_ASSISTANT_EVENT,
  type OpenAssistantDetail,
} from '@/lib/ai/assistant-availability'
import { useLanguage } from '@/lib/i18n'

/**
 * Mounts the global assistant without any floating trigger (AI never lives in a floating button).
 * It opens through window events (command palette, sidebar); its code is loaded on the first one.
 */
export function AIChatLayoutBridge() {
  const { t } = useLanguage()
  const [assistant, setAssistant] = useState<{
    Chat: typeof AIChat
    opening: OpenAssistantDetail
  } | null>(null)
  /** The request being loaded; the last question asked wins. */
  const openingRef = useRef<OpenAssistantDetail | null>(null)

  useEffect(() => markAssistantMounted(), [])

  useEffect(() => {
    if (assistant) return

    const open = (detail: OpenAssistantDetail) => {
      const isLoading = openingRef.current !== null
      openingRef.current = { ...openingRef.current, ...detail }
      if (isLoading) return
      import('@/components/ai-chat')
        .then(({ AIChat: Chat }) => setAssistant({ Chat, opening: openingRef.current ?? {} }))
        .catch(() => {
          openingRef.current = null
          toast.error(t('general.error'))
        })
    }
    const onOpen = (e: Event) => {
      const prompt = (e as CustomEvent<OpenAssistantDetail>).detail?.prompt
      open(prompt ? { prompt } : {})
    }
    const onToggle = () => open({})
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        open({})
      }
    }

    window.addEventListener(OPEN_ASSISTANT_EVENT, onOpen)
    window.addEventListener('toggle-ai-chat', onToggle)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener(OPEN_ASSISTANT_EVENT, onOpen)
      window.removeEventListener('toggle-ai-chat', onToggle)
      window.removeEventListener('keydown', onKey)
    }
  }, [assistant, t])

  return assistant ? (
    <assistant.Chat showFloatingTrigger={false} opening={assistant.opening} />
  ) : null
}
