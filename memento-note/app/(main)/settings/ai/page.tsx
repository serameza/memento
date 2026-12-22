import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { AISettingsPanel } from '@/components/ai/ai-settings-panel'
import { ByokSettingsPanel } from '@/components/ai/byok-settings-panel'
import { getAISettings } from '@/app/actions/ai-settings'
import { AISettingsHeader } from './ai-settings-header'
import { AiConsentGroup } from './ai-consent-group'

export default async function AISettingsPage() {
  const session = await auth()

  if (!session?.user) {
    redirect('/api/auth/signin')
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
