import prisma from '@/lib/prisma'

/**
 * First-admin bootstrap: ADMIN_EMAIL is promoted only while no admin exists, and only once the
 * email is proven (Google sign-in or verified address). Afterwards roles are managed in /admin,
 * so a manual demotion is never undone by a later sign-in.
 */
export async function maybeBootstrapAdmin(
  userId: string,
  email: string | null | undefined,
): Promise<boolean> {
  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase()
  if (!adminEmail || email?.toLowerCase() !== adminEmail) return false

  const existingAdmin = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
    select: { id: true },
  })
  if (existingAdmin) return false

  await prisma.user.update({ where: { id: userId }, data: { role: 'ADMIN' } })
  return true
}
