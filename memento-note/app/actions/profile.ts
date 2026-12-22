'use server'

import { revalidatePath } from 'next/cache'
import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { MIN_PASSWORD_LENGTH } from '@/lib/auth/password'

const ProfileSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
})

const PasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `New password must be at least ${MIN_PASSWORD_LENGTH} characters`),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })

export async function updateProfile(data: { name: string }) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const validated = ProfileSchema.safeParse(data)
  if (!validated.success) {
    return { error: validated.error.flatten().fieldErrors }
  }

  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { name: validated.data.name },
    })
    revalidatePath('/settings/profile')
    return { success: true }
  } catch (error) {
    return { error: { _form: ['Failed to update profile'] } }
  }
}

export async function changePassword(formData: FormData) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const rawData = {
    currentPassword: formData.get('currentPassword'),
    newPassword: formData.get('newPassword'),
    confirmPassword: formData.get('confirmPassword'),
  }

  const validated = PasswordSchema.safeParse(rawData)
  if (!validated.success) {
    return { error: validated.error.flatten().fieldErrors }
  }

  const { currentPassword, newPassword } = validated.data

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
  })

  if (!user || !user.password) {
    return { error: { _form: ['User not found'] } }
  }

  const passwordsMatch = await bcrypt.compare(currentPassword, user.password)
  if (!passwordsMatch) {
    return { error: { currentPassword: ['Incorrect current password'] } }
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10)

  try {
    await prisma.user.update({
      where: { id: session.user.id },
      // Sign out every session, this one included: the user signs in again with the new password.
      data: { password: hashedPassword, sessionVersion: { increment: 1 } },
    })
    return { success: true }
  } catch (error) {
    return { error: { _form: ['Failed to change password'] } }
  }
}
