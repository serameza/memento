'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { logAuditEvent } from '@/lib/audit-log'
import { MIN_PASSWORD_LENGTH } from '@/lib/auth/password'

const CreateUserSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`),
  role: z.enum(['USER', 'ADMIN']).default('USER'),
})

async function checkAdmin() {
  const session = await auth()
  if (!session?.user?.id || (session.user as any).role !== 'ADMIN') {
    throw new Error('Unauthorized: Admin access required')
  }
  return session
}

const userListSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
  lastSeenAt: true,
} as const

/** Number of sign-ins of each user, from the audit log. */
async function loginCounts(): Promise<Map<string, number>> {
  const rows = await prisma.auditLog.groupBy({
    by: ['userId'],
    where: { action: 'LOGIN', userId: { not: null } },
    _count: { _all: true },
  })
  return new Map(rows.map((r) => [r.userId as string, r._count._all]))
}

export async function getUsers() {
  await checkAdmin()
  const counts = await loginCounts().catch(() => new Map<string, number>())
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: userListSelect,
  })
  return users.map((u) => ({ ...u, loginCount: counts.get(u.id) ?? 0 }))
}

export async function createUser(formData: FormData) {
  await checkAdmin()

  const rawData = {
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
    role: formData.get('role'),
  }

  const validatedFields = CreateUserSchema.safeParse(rawData)

  if (!validatedFields.success) {
    return {
      error: validatedFields.error.flatten().fieldErrors,
    }
  }

  const { name, email, password, role } = validatedFields.data
  const hashedPassword = await bcrypt.hash(password, 10)

  try {
    await prisma.user.create({
      data: {
        name,
        email: email.toLowerCase(),
        password: hashedPassword,
        role,
        // The administrator vouches for the address: without this, sign-in asks for a confirmation
        // e-mail that nobody sent.
        emailVerified: new Date(),
      },
    })
    revalidatePath('/admin', 'layout')
    return { success: true }
  } catch (error: any) {
    if (error.code === 'P2002') {
      return { error: { email: ['Email already exists'] } }
    }
    return { error: { _form: ['Failed to create user'] } }
  }
}

export async function deleteUser(userId: string) {
  const session = await checkAdmin()

  if (session.user?.id === userId) {
    throw new Error('You cannot delete your own account')
  }

  try {
    await prisma.user.delete({
      where: { id: userId },
    })
    revalidatePath('/admin', 'layout')
    return { success: true }
  } catch (error) {
    throw new Error('Failed to delete user')
  }
}

export async function updateUserRole(userId: string, newRole: string) {
  const session = await checkAdmin()

  if (session.user?.id === userId) {
    throw new Error('You cannot change your own role')
  }

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { role: newRole, sessionVersion: { increment: 1 } },
    })
    revalidatePath('/admin', 'layout')
    return { success: true }
  } catch (error) {
    throw new Error('Failed to update role')
  }
}

/** Gives an account a random password, returned once for the administrator to pass on. */
export async function resetUserPassword(userId: string): Promise<{ password: string }> {
  const session = await checkAdmin()

  if (session.user?.id === userId) {
    throw new Error('Change your own password in your settings')
  }

  const password = randomBytes(12).toString('base64url')
  await prisma.user.update({
    where: { id: userId },
    // The version change signs out every open session of the account.
    data: { password: await bcrypt.hash(password, 10), sessionVersion: { increment: 1 } },
  })
  logAuditEvent({ userId, action: 'PASSWORD_RESET', metadata: { byAdmin: session.user?.id } })
  return { password }
}
