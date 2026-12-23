'use client'

import { useEffect } from 'react'
import { toast } from 'sonner'
import { OPEN_ASSISTANT_EVENT } from '@/lib/ai/assistant-availability'
import { useLanguage } from '@/lib/i18n'

/** Public demo: takes the place of the assistant, and says that there is no AI to whoever opens it. */
export function DemoAssistant() {
  const { t } = useLanguage()

  useEffect(() => {
    const explain = () => toast.info(t('demo.noAi'), { id: 'demo-no-ai' })
    window.addEventListener(OPEN_ASSISTANT_EVENT, explain)
    window.addEventListener('toggle-ai-chat', explain)
    return () => {
      window.removeEventListener(OPEN_ASSISTANT_EVENT, explain)
      window.removeEventListener('toggle-ai-chat', explain)
    }
  }, [t])

  return null
}
