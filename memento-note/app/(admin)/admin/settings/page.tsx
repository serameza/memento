import { getSystemConfig } from '@/app/actions/admin-settings'
import { AdminPage } from '@/components/admin-ui'
import { AdminSettingsForm } from './admin-settings-form'
import { SettingsHeader } from './settings-header'

export default async function AdminSettingsPage() {
  const config = await getSystemConfig()

  return (
    <AdminPage>
      <SettingsHeader config={config} />
      <AdminSettingsForm config={config} />
    </AdminPage>
  )
}
