'use client'

import { useState } from 'react'
import Link from 'next/link'
import { updateAISettings } from '@/app/actions/ai-settings'
import { Switch } from '@/components/ui/switch'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import {
  AdminFigures,
  AdminHeader,
  AdminPage,
  adminPillLink,
  countLabel,
} from '@/components/admin-ui'
import { SettingsGroup, SettingsPill, SettingsRow } from '@/components/settings/settings-rows'

interface FeatureState {
  titleSuggestions: boolean
  semanticSearch: boolean
  paragraphRefactor: boolean
  memoryEcho: boolean
  languageDetection: boolean
  autoLabeling: boolean
}

interface ProviderInfo {
  name: string
  status: string
}

const isProviderReady = (status: string) => status === 'Connected' || status === 'Available'

export function AdminAIPageClient({
  initialFeatures,
  providers,
}: {
  initialFeatures: FeatureState
  providers: ProviderInfo[]
}) {
  const [features, setFeatures] = useState<FeatureState>(initialFeatures)
  const [saving, setSaving] = useState<string | null>(null)
  const { t } = useLanguage()

  const handleToggle = async (key: keyof FeatureState, value: boolean) => {
    setSaving(key)
    setFeatures((prev) => ({ ...prev, [key]: value }))
    try {
      await updateAISettings({ [key]: value })
      toast.success(t('admin.ai.settingUpdated'))
    } catch {
      toast.error(t('admin.ai.updateFailedShort'))
      setFeatures((prev) => ({ ...prev, [key]: !value }))
    } finally {
      setSaving(null)
    }
  }

  const featureList = [
    {
      key: 'titleSuggestions' as const,
      label: t('admin.ai.titleSuggestions'),
      description: t('admin.ai.titleSuggestionsDesc'),
    },
    {
      key: 'paragraphRefactor' as const,
      label: t('admin.ai.aiAssistant'),
      description: t('admin.ai.aiAssistantDesc'),
    },
    {
      key: 'memoryEcho' as const,
      label: t('admin.ai.memoryEchoFeature'),
      description: t('admin.ai.memoryEchoFeatureDesc'),
    },
    {
      key: 'languageDetection' as const,
      label: t('admin.ai.languageDetection'),
      description: t('admin.ai.languageDetectionDesc'),
    },
    {
      key: 'autoLabeling' as const,
      label: t('admin.ai.autoLabeling'),
      description: t('admin.ai.autoLabelingDesc'),
    },
  ]

  const activeCount = featureList.filter((f) => features[f.key]).length
  const readyProviders = providers.filter((p) => isProviderReady(p.status)).length
  const intro = [
    countLabel(t, 'appViews.admin.ai.intro', activeCount, String, { total: featureList.length }),
    countLabel(t, 'appViews.admin.ai.providers', readyProviders),
  ].join(' ')

  const statusLabel = (status: string) =>
    status === 'Connected'
      ? t('appViews.admin.ai.statusConnected')
      : status === 'Available'
        ? t('appViews.admin.ai.statusAvailable')
        : t('appViews.admin.ai.statusMissing')

  return (
    <AdminPage>
      <AdminHeader
        title={t('admin.ai.pageTitle')}
        intro={intro}
        actions={
          <>
            <a href="/admin/ai-test" className={adminPillLink}>
              {t('admin.ai.openTestPanel')}
            </a>
            <Link href="/admin/settings" className={adminPillLink}>
              {t('admin.ai.configure')}
            </Link>
          </>
        }
      />

      <AdminFigures
        className="lg:grid-cols-3"
        items={[
          {
            key: 'features',
            value: `${activeCount} / ${featureList.length}`,
            label: t('admin.ai.activeFeatures'),
          },
          { key: 'providers', value: readyProviders, label: t('admin.ai.configuredProviders') },
          {
            key: 'requests',
            value: '—',
            label: t('admin.ai.recentRequests'),
            hint: t('admin.ai.comingSoon'),
          },
        ]}
      />

      <div className="mt-12 grid items-start gap-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-10">
        <SettingsGroup
          title={t('admin.ai.features')}
          description={t('appViews.admin.ai.featuresDesc')}
        >
          {featureList.map(({ key, label, description }) => (
            <SettingsRow
              key={key}
              label={label}
              description={description}
              htmlFor={`ai-feature-${key}`}
              control={
                <Switch
                  id={`ai-feature-${key}`}
                  checked={features[key]}
                  onCheckedChange={(v) => handleToggle(key, v)}
                  disabled={saving === key}
                />
              }
            />
          ))}
        </SettingsGroup>

        <SettingsGroup
          title={t('admin.ai.providerStatus')}
          description={t('appViews.admin.ai.providersDesc')}
        >
          {providers.map((provider) => (
            <SettingsRow
              key={provider.name}
              label={provider.name}
              control={
                <SettingsPill dot tone={isProviderReady(provider.status) ? 'success' : 'neutral'}>
                  {statusLabel(provider.status)}
                </SettingsPill>
              }
            />
          ))}
        </SettingsGroup>
      </div>
    </AdminPage>
  )
}
