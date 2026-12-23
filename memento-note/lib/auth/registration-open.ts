import { getSystemConfig } from '@/lib/config'
import { isDemoMode } from '@/lib/demo/mode'
import prisma from '@/lib/prisma'

/**
 * Registration is open unless the admin setting (Admin → Settings) closes it; no environment
 * variable does. A database without any account is always open, otherwise nobody could create
 * the first one. The public demo is the exception: its visitors get temporary accounts, and the
 * first one to arrive must not become the administrator.
 */
export async function isRegistrationOpen(): Promise<boolean> {
  if (isDemoMode()) return false
  const config = await getSystemConfig()
  if (config.ALLOW_REGISTRATION !== 'false') return true
  return (await prisma.user.count()) === 0
}
