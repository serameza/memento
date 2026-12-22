'use client'

import { AI_TESTER } from './ai-tester'
import { useLanguage } from '@/lib/i18n'
import { AdminHeader, AdminPage } from '@/components/admin-ui'
import { SettingsGroup } from '@/components/settings/settings-rows'

const TESTS = [
  {
    type: 'tags',
    titleKey: 'admin.aiTest.tagsTestTitle',
    descriptionKey: 'admin.aiTest.tagsTestDescription',
  },
  {
    type: 'embeddings',
    titleKey: 'admin.aiTest.embeddingsTestTitle',
    descriptionKey: 'admin.aiTest.embeddingsTestDescription',
  },
  {
    type: 'chat',
    titleKey: 'admin.aiTest.chatTestTitle',
    descriptionKey: 'admin.aiTest.chatTestDescription',
  },
] as const

export default function AITestPage() {
  const { t } = useLanguage()

  return (
    <AdminPage>
      <AdminHeader
        back={{ href: '/admin/settings', label: t('admin.settings') }}
        title={t('admin.aiTest.title')}
        intro={t('appViews.admin.aiTest.intro', { count: TESTS.length })}
        meta={<span className="max-w-[62ch]">{t('admin.aiTest.description')}</span>}
      />

      <div className="max-w-[760px] space-y-12">
        {TESTS.map((test) => (
          <SettingsGroup
            key={test.type}
            title={t(test.titleKey)}
            description={t(test.descriptionKey)}
          >
            <AI_TESTER type={test.type} />
          </SettingsGroup>
        ))}

        <p className="max-w-[62ch] text-[13px] leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">{t('admin.aiTest.tipTitle')}</span>{' '}
          {t('admin.aiTest.tipContent')}
        </p>
      </div>
    </AdminPage>
  )
}
