import { RegisterForm } from '@/components/register-form'
import { isGoogleAuthEnabled } from '@/lib/auth-providers'
import { isRegistrationOpen } from '@/lib/auth/registration-open'
import prisma from '@/lib/prisma'
import { redirect } from 'next/navigation'

export default async function RegisterPage() {
  if (!(await isRegistrationOpen())) {
    redirect('/login')
  }

  const isFirstAccount = (await prisma.user.count()) === 0

  return <RegisterForm googleAuthEnabled={isGoogleAuthEnabled()} isFirstAccount={isFirstAccount} />
}
