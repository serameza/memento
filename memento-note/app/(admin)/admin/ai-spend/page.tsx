import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { computeAiSpend, isPeriodKey } from '@/lib/ai/usage/spend'
import { AiSpendAdminClient } from './ai-spend-admin-client'

export const dynamic = 'force-dynamic'

export default async function AdminAiSpendPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>
}) {
  const session = await auth()
  if (!session?.user?.id || (session.user as { role?: string }).role !== 'ADMIN') redirect('/home')
  const { period } = await searchParams
  const report = await computeAiSpend(
    isPeriodKey(period) ? period : new Date().toISOString().slice(0, 7),
  )
  return <AiSpendAdminClient report={report} />
}
