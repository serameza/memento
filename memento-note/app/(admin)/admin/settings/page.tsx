import { getAdminConfig } from '@/app/actions/admin-settings'
import { AdminPage } from '@/components/admin-ui'
import { AdminSettingsForm } from './admin-settings-form'
import { SettingsHeader } from './settings-header'

export default async function AdminSettingsPage() {
  const { settings, savedSecrets } = await getAdminConfig()

  return (
    <AdminPage>
      <SettingsHeader config={settings} />
      <AdminSettingsForm config={settings} savedSecrets={savedSecrets} />
    </AdminPage>
  )
}
