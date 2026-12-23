import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { demoFirstPage } from '@/lib/demo/first-page'

export default async function RootPage() {
  const userId = (await auth())?.user?.id
  redirect(userId ? ((await demoFirstPage(userId)) ?? '/home') : '/login')
}
