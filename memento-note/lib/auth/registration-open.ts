import { getSystemConfig } from '@/lib/config'
import prisma from '@/lib/prisma'

/**
 * Registration is open unless the admin setting (Admin → Settings) closes it; no environment
 * variable does. A database without any account is always open, otherwise nobody could create
 * the first one.
 */
export async function isRegistrationOpen(): Promise<boolean> {
  const config = await getSystemConfig()
  if (config.ALLOW_REGISTRATION !== 'false') return true
  return (await prisma.user.count()) === 0
}
