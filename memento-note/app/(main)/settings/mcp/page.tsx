import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { McpSettingsPanel } from '@/components/mcp/mcp-settings-panel'
import { getMcpServerStatus, listMcpKeys } from '@/app/actions/mcp-keys'

export default async function McpSettingsPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')

  const [keys, serverStatus] = await Promise.all([listMcpKeys(), getMcpServerStatus()])

  return <McpSettingsPanel initialKeys={keys} serverStatus={serverStatus} />
}
