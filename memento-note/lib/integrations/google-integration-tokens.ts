import { readIntegrationMeta, writeIntegrationMeta } from '@/lib/integrations/integration-tokens'

export function getGoogleOAuthCredentials() {
  return {
    clientId: process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.AUTH_GOOGLE_ID || '',
    clientSecret: process.env.GOOGLE_CALENDAR_CLIENT_SECRET || process.env.AUTH_GOOGLE_SECRET || '',
  }
}

export async function getGoogleTokens(
  userId: string,
  prefix: 'calendar' | 'gmail',
): Promise<{ accessToken: string; refreshToken: string } | null> {
  const meta = await readIntegrationMeta(userId)
  const accessToken = meta[`${prefix}AccessToken`] as string | undefined
  const refreshToken = meta[`${prefix}RefreshToken`] as string | undefined
  if (accessToken && refreshToken) return { accessToken, refreshToken }
  return null
}

export async function refreshGoogleAccessToken(
  userId: string,
  prefix: 'calendar' | 'gmail',
  refreshToken: string,
): Promise<string | null> {
  const { clientId, clientSecret } = getGoogleOAuthCredentials()
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  })
  const data = await res.json()
  if (!data.access_token) return null

  const meta = await readIntegrationMeta(userId)
  meta[`${prefix}AccessToken`] = data.access_token
  await writeIntegrationMeta(userId, meta)
  return data.access_token as string
}
