/**
 * Gmail scanner: extracts flights, parcels and subscriptions into notes and reminders.
 */

import { escapeHtml } from '@/lib/ai/markdown-to-note-html'
import { languageOfUser } from '@/lib/i18n/detect-user-language'
import { getTranslationValue, loadTranslations } from '@/lib/i18n/load-translations'
import prisma from '@/lib/prisma'
import { getChatProvider } from '@/lib/ai/factory'
import { getSystemConfig } from '@/lib/config'
import { hasPersistedAiConsent } from '@/lib/consent/server-consent'
import {
  getGoogleTokens,
  refreshGoogleAccessToken,
} from '@/lib/integrations/google-integration-tokens'
import { runWithAiUsage } from '@/lib/ai/usage/context'

const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me'

const SCAN_QUERIES: { category: string; q: string }[] = [
  { category: 'flight', q: 'subject:(flight OR boarding OR vol OR "boarding pass") newer_than:7d' },
  {
    category: 'package',
    q: 'from:(amazon OR ups OR fedex OR dhl OR laposte OR colissimo) newer_than:7d',
  },
  {
    category: 'subscription',
    q: 'subject:(renewal OR reconduction OR renouvellement OR abonnement) newer_than:30d',
  },
]

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/')
  return Buffer.from(normalized, 'base64').toString('utf-8')
}

function extractBody(payload: any): string {
  if (!payload) return ''
  if (payload.body?.data) {
    const raw = decodeBase64Url(payload.body.data)
    return raw
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 4000)
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return decodeBase64Url(part.body.data).slice(0, 4000)
      }
    }
    for (const part of payload.parts) {
      const nested = extractBody(part)
      if (nested) return nested
    }
  }
  return ''
}

async function gmailFetch(userId: string, path: string, accessToken: string, refreshToken: string) {
  let token = accessToken
  let res = await fetch(`${GMAIL_API}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (res.status === 401 && refreshToken) {
    const refreshed = await refreshGoogleAccessToken(userId, 'gmail', refreshToken)
    if (refreshed) {
      token = refreshed
      res = await fetch(`${GMAIL_API}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    }
  }
  return res
}

async function extractStructured(
  userId: string,
  category: string,
  subject: string,
  body: string,
): Promise<Record<string, unknown> | null> {
  const config = await getSystemConfig()
  const provider = getChatProvider(config)
  if (!provider) return null

  const schemas: Record<string, string> = {
    flight:
      '{"airline":"","flightNumber":"","departureDate":"ISO8601","departureAirport":"","arrivalAirport":"","confirmationCode":""}',
    package: '{"carrier":"","trackingNumber":"","expectedDelivery":"ISO8601","status":""}',
    subscription: '{"serviceName":"","renewalDate":"ISO8601","amount":0,"currency":"EUR"}',
  }

  const prompt = `Extrais les données structurées de cet email (${category}). Retourne UNIQUEMENT du JSON valide selon ce schéma: ${schemas[category] || '{}'}
Sujet: ${subject}
Corps: ${body.slice(0, 2500)}`

  try {
    const raw = await runWithAiUsage({ userId, feature: 'auto_tag' }, () =>
      provider.generateText(prompt),
    )
    const match = raw.match(/\{[\s\S]*\}/)
    if (!match) return null
    return JSON.parse(match[0])
  } catch {
    return null
  }
}

function buildNoteFromExtraction(
  category: string,
  subject: string,
  data: Record<string, unknown>,
  t: (key: string) => string,
) {
  // The values come from an email: escaped before they enter the note's HTML.
  const text = (value: unknown) => escapeHtml(String(value || '—'))
  const date = (value: unknown) => {
    const parsed = value ? new Date(String(value)) : null
    return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null
  }
  const heading = (title: string) => `<p><strong>${escapeHtml(title)}</strong></p>`
  const line = (key: string, value: string) => `<p>${t(key)}: ${value}</p>`
  const titled = (key: string, name: unknown) => (name ? `${t(key)} ${name}` : subject.slice(0, 80))

  if (category === 'flight') {
    const title = titled('gmail.flight', data.flightNumber || data.airline)
    const departure = date(data.departureDate)
    const reminder = departure ? new Date(departure.getTime() - 3 * 60 * 60 * 1000) : null
    const route = `<p>${text(data.departureAirport)} → ${text(data.arrivalAirport)}</p>`
    const html = heading(title) + route + line('gmail.confirmation', text(data.confirmationCode))
    return { title, content: html, reminder }
  }
  if (category === 'package') {
    const title = titled('gmail.parcel', data.trackingNumber || data.carrier)
    const reminder = date(data.expectedDelivery)
    const html =
      heading(title) +
      line('gmail.carrier', text(data.carrier)) +
      line('gmail.tracking', text(data.trackingNumber)) +
      line('gmail.status', text(data.status))
    return { title, content: html, reminder }
  }
  const title = titled('gmail.subscription', data.serviceName)
  const renewal = date(data.renewalDate)
  const reminder = renewal ? new Date(renewal.getTime() - 7 * 24 * 60 * 60 * 1000) : null
  const amount = `${text(data.amount ?? '—')} ${escapeHtml(String(data.currency || ''))}`
  const html =
    heading(title) + line('gmail.renewal', text(data.renewalDate)) + line('gmail.amount', amount)
  return { title, content: html, reminder }
}

/** Translator for the language of the notes this scan creates. */
async function noteTranslator(userId: string): Promise<(key: string) => string> {
  const translations = await loadTranslations(await languageOfUser(userId))
  return (key) => getTranslationValue(translations, key)
}

class GmailScannerService {
  async scanUser(userId: string): Promise<{ processed: number; created: number }> {
    // Email bodies are sent to the AI provider: never without the user's AI consent.
    if (!(await hasPersistedAiConsent(userId))) return { processed: 0, created: 0 }
    const tokens = await getGoogleTokens(userId, 'gmail')
    if (!tokens) return { processed: 0, created: 0 }

    const t = await noteTranslator(userId)
    let processed = 0
    let created = 0

    for (const { category, q } of SCAN_QUERIES) {
      const listRes = await gmailFetch(
        userId,
        `/messages?maxResults=5&q=${encodeURIComponent(q)}`,
        tokens.accessToken,
        tokens.refreshToken,
      )
      if (!listRes.ok) continue
      const listJson = await listRes.json()
      const ids: string[] = (listJson.messages || []).map((m: { id: string }) => m.id)

      for (const messageId of ids) {
        const exists = await prisma.gmailScanHistory.findUnique({
          where: { userId_messageId: { userId, messageId } },
        })
        if (exists) continue

        const msgRes = await gmailFetch(
          userId,
          `/messages/${messageId}?format=full`,
          tokens.accessToken,
          tokens.refreshToken,
        )
        if (!msgRes.ok) continue
        processed++

        const msg = await msgRes.json()
        const headers: { name: string; value: string }[] = msg.payload?.headers || []
        const subject =
          headers.find((h) => h.name.toLowerCase() === 'subject')?.value || t('gmail.noSubject')
        const body = extractBody(msg.payload)

        const extracted = await extractStructured(userId, category, subject, body)
        if (!extracted) {
          await prisma.gmailScanHistory.create({
            data: { userId, messageId, category, data: { subject, skipped: true } },
          })
          continue
        }

        const built = buildNoteFromExtraction(category, subject, extracted, t)
        const note = await prisma.note.create({
          data: {
            userId,
            title: built.title,
            content: built.content,
            type: 'richtext',
            labels: JSON.stringify(['gmail', category]),
            reminder: built.reminder,
            autoGenerated: true,
          },
        })

        await prisma.gmailScanHistory.create({
          data: {
            userId,
            messageId,
            category,
            data: extracted as object,
            noteId: note.id,
          },
        })
        created++
      }
    }

    return { processed, created }
  }

  async getStatus(userId: string) {
    const tokens = await getGoogleTokens(userId, 'gmail')
    const recent = await prisma.gmailScanHistory.count({
      where: {
        userId,
        scannedAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        noteId: { not: null },
      },
    })
    return { connected: !!tokens, recentCaptures: recent }
  }
}

export const gmailScannerService = new GmailScannerService()
