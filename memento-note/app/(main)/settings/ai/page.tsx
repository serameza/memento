import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { Sparkles } from 'lucide-react'
import { AISettingsPanel } from '@/components/ai/ai-settings-panel'
import { ByokSettingsPanel } from '@/components/ai/byok-settings-panel'
import { getAISettings } from '@/app/actions/ai-settings'
import { AISettingsHeader } from './ai-settings-header'
import { AiConsentGroup } from './ai-consent-group'
import { ViewEmpty } from '@/components/view-header'
import { isDemoMode } from '@/lib/demo/mode'
import { getServerTranslator } from '@/lib/i18n/server-translator'

export default async function AISettingsPage() {
  const session = await auth()

  if (!session?.user) {
    redirect('/api/auth/signin')
  }

  // Nobody should type a key into a public demo, which would refuse it anyway.
  if (isDemoMode()) {
    const t = await getServerTranslator()
    return <ViewEmpty className="py-12" icon={<Sparkles />} title={t('demo.noAi')} />
  }

  const settings = await getAISettings()

  // Provider and key, then consent, then what the AI does: the three questions in reading order.
  return (
    <>
      <ByokSettingsPanel />
      <AiConsentGroup />
      <AISettingsPanel initialSettings={settings} isAdmin={session.user.role === 'ADMIN'} />
      <AISettingsHeader />
    </>
  )
}
