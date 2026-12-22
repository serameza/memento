import { LoginForm } from '@/components/login-form'
import { isGoogleAuthEnabled } from '@/lib/auth-providers'
import { isRegistrationOpen } from '@/lib/auth/registration-open'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const allowRegister = await isRegistrationOpen()
  const { error: authError } = await searchParams

  return (
    <LoginForm
      allowRegister={allowRegister}
      googleAuthEnabled={isGoogleAuthEnabled()}
      authError={authError}
    />
  )
}
