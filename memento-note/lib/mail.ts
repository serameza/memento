import nodemailer from 'nodemailer'
import { getSystemConfig } from './config'
import { isDemoMode } from './demo/mode'

interface InlineAttachment {
  filename: string
  content: Buffer
  cid: string
}

interface MailOptions {
  to: string
  subject: string
  html: string
  attachments?: InlineAttachment[]
}

interface MailResult {
  success: boolean
  messageId?: string
  error?: string
}

type EmailProvider = 'auto' | 'resend' | 'smtp'

/**
 * Send email.
 * - 'auto': try Resend first (if key set), fall back to SMTP on failure
 * - 'smtp': force SMTP only
 * - 'resend': force Resend only
 * Supports inline image attachments via cid: references in HTML.
 */
export async function sendEmail(
  { to, subject, html, attachments }: MailOptions,
  provider: EmailProvider = 'auto',
): Promise<MailResult> {
  if (isDemoMode()) return { success: false, error: 'E-mail is turned off in the demo (DEMO_MODE)' }

  const config = await getSystemConfig()
  const resendKey = config.RESEND_API_KEY || process.env.RESEND_API_KEY

  // Force SMTP
  if (provider === 'smtp') {
    return sendViaSMTP(config, { to, subject, html, attachments })
  }

  // Force Resend (no fallback)
  if (provider === 'resend') {
    if (!resendKey) return { success: false, error: 'No Resend API key configured' }
    return sendViaResend(resendKey, config, { to, subject, html, attachments })
  }

  // Auto: try Resend, fall back to SMTP
  if (resendKey) {
    const result = await sendViaResend(resendKey, config, { to, subject, html, attachments })
    if (result.success) return result

    console.warn('[Mail] Resend failed, falling back to SMTP:', result.error)
    return sendViaSMTP(config, { to, subject, html, attachments })
  }

  return sendViaSMTP(config, { to, subject, html, attachments })
}

/** Whether this server can send e-mail at all (Resend key or SMTP server set). */
export async function isMailConfigured(): Promise<boolean> {
  if (isDemoMode()) return false
  const config = await getSystemConfig()
  return Boolean(config.RESEND_API_KEY || config.SMTP_HOST)
}

async function sendViaResend(
  apiKey: string,
  config: Record<string, string>,
  { to, subject, html, attachments }: MailOptions,
): Promise<MailResult> {
  try {
    const { Resend } = await import('resend')
    const resend = new Resend(apiKey)

    // Use configured from address (DB config takes priority over env vars)
    const configuredFrom = config.SMTP_FROM || process.env.SMTP_FROM || config.RESEND_FROM || ''
    let from: string
    if (configuredFrom) {
      from = configuredFrom.includes('<') ? configuredFrom : `Memento <${configuredFrom}>`
    } else {
      const hostname = mailDomain(config)
      from = hostname ? `Memento <noreply@${hostname}>` : 'Memento <onboarding@resend.dev>'
    }

    // Resend supports attachments with inline content
    const resendAttachments = attachments?.map((att) => ({
      filename: att.filename,
      content: att.content.toString('base64'),
      content_type: att.filename.endsWith('.png') ? 'image/png' : 'image/jpeg',
      disposition: 'inline' as const,
      content_id: att.cid,
    }))

    const { data, error } = await resend.emails.send({
      from,
      to,
      subject,
      html,
      attachments: resendAttachments,
    })

    if (error) {
      const msg = error.message || String(error)
      if (msg.includes('own email address')) {
        return {
          success: false,
          error: `Resend test mode: e-mails can only be sent to the address of the Resend account. Verify your domain on resend.com/domains and set SMTP_FROM to an address on it. Details: ${msg}`,
        }
      }
      return { success: false, error: msg }
    }

    return { success: true, messageId: data?.id }
  } catch (error: any) {
    return { success: false, error: `Resend: ${error.message}` }
  }
}

/** Host name of this server when it can serve as an e-mail domain, otherwise ''. */
function mailDomain(config: Record<string, string>): string {
  const rawUrl = config.NEXTAUTH_URL || process.env.NEXTAUTH_URL || ''
  try {
    const { hostname } = new URL(rawUrl)
    return hostname === 'localhost' || /^[\d.]+$/.test(hostname) ? '' : hostname
  } catch {
    return ''
  }
}

async function sendViaSMTP(
  config: Record<string, string>,
  { to, subject, html, attachments }: MailOptions,
): Promise<MailResult> {
  const host = config.SMTP_HOST || process.env.SMTP_HOST
  const port = parseInt(config.SMTP_PORT || process.env.SMTP_PORT || '587')
  const user = (config.SMTP_USER || process.env.SMTP_USER || '').trim()
  const pass = (config.SMTP_PASS || process.env.SMTP_PASS || '').trim()
  const from =
    config.SMTP_FROM || process.env.SMTP_FROM || `noreply@${mailDomain(config) || 'localhost'}`

  if (!host) {
    return { success: false, error: 'SMTP host is not configured' }
  }

  const forceSecure = config.SMTP_SECURE === 'true'
  const isPort465 = port === 465
  const secure = forceSecure || isPort465
  const ignoreCerts = config.SMTP_IGNORE_CERT === 'true'

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    family: 4,
    authMethod: 'LOGIN',
    connectionTimeout: 10000,
    tls: {
      rejectUnauthorized: !ignoreCerts,
      ciphers: ignoreCerts ? 'SSLv3' : undefined,
    },
  } as any)

  try {
    await transporter.verify()

    // Build nodemailer inline attachments with cid
    const smtpAttachments = attachments?.map((att) => ({
      filename: att.filename,
      content: att.content,
      cid: att.cid,
    }))

    const info = await transporter.sendMail({
      from: `"Memento" <${from}>`,
      to,
      subject,
      html,
      attachments: smtpAttachments,
    })
    return { success: true, messageId: info.messageId }
  } catch (error: any) {
    console.error('SMTP error:', error)
    return { success: false, error: `SMTP: ${error.message} (Code: ${error.code})` }
  }
}
