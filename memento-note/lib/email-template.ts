import { siteOrigin } from '@/lib/seo/site'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

type EmailContent = {
  title: string
  /** Plain-text paragraphs: escaped here. */
  paragraphs: string[]
  action?: { label: string; href: string }
  footer: string
}

/** The one layout of the account e-mails. Styles are inline: most mail clients drop the rest. */
export function renderEmail({ title, paragraphs, action, footer }: EmailContent): string {
  const text = paragraphs
    .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6">${escapeHtml(p)}</p>`)
    .join('\n')
  const button = action
    ? `<p style="margin:28px 0"><a href="${escapeHtml(action.href)}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#1c1b18;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none">${escapeHtml(action.label)}</a></p>`
    : ''

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body dir="auto" style="margin:0;padding:32px 16px;background:#f2efe8;color:#1c1b18;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px;border-radius:16px;background:#ffffff">
    <a href="${siteOrigin()}" style="color:#1c1b18;font-family:Georgia,serif;font-size:20px;text-decoration:none">Memento</a>
    <h1 style="margin:28px 0 16px;font-family:Georgia,serif;font-size:28px;font-weight:400;line-height:1.2">${escapeHtml(title)}</h1>
    ${text}
    ${button}
    <p style="margin:32px 0 0;font-size:12px;color:#6b665c">${escapeHtml(footer)}</p>
  </div>
</body>
</html>`
}
