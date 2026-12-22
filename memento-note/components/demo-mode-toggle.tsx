'use client'

import { useState } from 'react'
import { Switch } from '@/components/ui/switch'
import { SettingsGroup, SettingsRow } from '@/components/settings/settings-rows'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'

interface DemoModeToggleProps {
  demoMode: boolean
  onToggle: (enabled: boolean) => Promise<void>
}

export function DemoModeToggle({ demoMode, onToggle }: DemoModeToggleProps) {
  const [isPending, setIsPending] = useState(false)
  const { t } = useLanguage()

  const handleToggle = async (checked: boolean) => {
    setIsPending(true)
    try {
      await onToggle(checked)
      if (checked) {
        toast.success(t('demoMode.activated'))
      } else {
        toast.success(t('demoMode.deactivated'))
      }
    } catch (error) {
      console.error('Error toggling demo mode:', error)
      toast.error(t('demoMode.toggleFailed'))
    } finally {
      setIsPending(false)
    }
  }

  return (
    <SettingsGroup>
      <SettingsRow
        label={t('demoMode.title')}
        description={t('demoMode.description')}
        htmlFor="settings-demo-mode"
        control={
          <Switch
            id="settings-demo-mode"
            checked={demoMode}
            onCheckedChange={handleToggle}
            disabled={isPending}
          />
        }
      >
        {demoMode && (
          <div className="mt-3 space-y-1.5 rounded-lg bg-surface-subtle px-3.5 py-3 text-[13px] text-muted-foreground">
            <p className="font-medium text-foreground">{t('demoMode.parametersActive')}</p>
            <p>{t('demoMode.similarityThreshold')}</p>
            <p>{t('demoMode.delayBetweenNotes')}</p>
            <p>{t('demoMode.unlimitedInsights')}</p>
          </div>
        )}
      </SettingsRow>
    </SettingsGroup>
  )
}
