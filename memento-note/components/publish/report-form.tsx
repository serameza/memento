'use client'

import { useState } from 'react'
import { Flag, Loader2, Check } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'

type ReportTarget = { kind: 'note'; slug: string } | { kind: 'site'; slug: string }

/** "Report this content" for a published note (/p/<slug>/report) or a notebook site (/c/<slug>/report). */
export function ReportForm({ target }: { target: ReportTarget }) {
  const { t } = useLanguage()
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [failed, setFailed] = useState(false)

  const handleSubmit = async () => {
    setSubmitting(true)
    setFailed(false)
    try {
      const res = await fetch('/api/notes/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          target.kind === 'site'
            ? { siteSlug: target.slug, reason, details }
            : { slug: target.slug, reason, details },
        ),
      })
      if (res.ok) setDone(true)
      else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#FAF9F5',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        style={{
          maxWidth: '440px',
          width: '100%',
          background: 'white',
          borderRadius: '16px',
          border: '1px solid rgba(0,0,0,0.08)',
          padding: '32px',
        }}
      >
        {done ? (
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                background: '#f0fdf4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
              }}
            >
              <Check size={24} style={{ color: '#22c55e' }} />
            </div>
            <h2
              style={{
                fontFamily: 'Georgia, serif',
                fontSize: '18px',
                fontWeight: 600,
                margin: '0 0 8px',
              }}
            >
              {t('publishReport.sentTitle')}
            </h2>
            <p style={{ fontSize: '14px', color: '#666', margin: 0 }}>
              {t('publishReport.sentBody')}
            </p>
          </div>
        ) : (
          <>
            <div
              style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px' }}
            >
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: '#fef2f2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Flag size={16} style={{ color: '#ef4444' }} />
              </div>
              <h2
                style={{
                  fontFamily: 'Georgia, serif',
                  fontSize: '17px',
                  fontWeight: 600,
                  margin: 0,
                }}
              >
                {t('publishReport.title')}
              </h2>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label
                htmlFor="report-reason"
                style={{
                  fontSize: '12px',
                  fontWeight: 500,
                  color: '#666',
                  display: 'block',
                  marginBottom: '8px',
                }}
              >
                {t('publishReport.reason')}
              </label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #ddd',
                  fontSize: '14px',
                  outline: 'none',
                  background: 'white',
                }}
              >
                <option value="">{t('publishReport.select')}</option>
                <option value="illegal">{t('publishReport.illegal')}</option>
                <option value="hate">{t('publishReport.hate')}</option>
                <option value="violence">{t('publishReport.violence')}</option>
                <option value="sexual">{t('publishReport.sexual')}</option>
                <option value="harassment">{t('publishReport.harassment')}</option>
                <option value="copyright">{t('publishReport.copyright')}</option>
                <option value="spam">{t('publishReport.spam')}</option>
                <option value="other">{t('publishReport.other')}</option>
              </select>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label
                htmlFor="report-details"
                style={{
                  fontSize: '12px',
                  fontWeight: 500,
                  color: '#666',
                  display: 'block',
                  marginBottom: '8px',
                }}
              >
                {t('publishReport.details')}
              </label>
              <textarea
                id="report-details"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder={t('publishReport.detailsPlaceholder')}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #ddd',
                  fontSize: '14px',
                  outline: 'none',
                  resize: 'none',
                  background: 'white',
                }}
              />
            </div>

            {failed && (
              <p role="alert" style={{ fontSize: '13px', color: '#b91c1c', margin: '0 0 12px' }}>
                {t('publishReport.failed')}
              </p>
            )}

            <button
              onClick={handleSubmit}
              disabled={!reason || submitting}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '10px',
                border: 'none',
                background: !reason || submitting ? '#ccc' : '#ef4444',
                color: 'white',
                fontSize: '14px',
                fontWeight: 600,
                cursor: !reason || submitting ? 'not-allowed' : 'pointer',
              }}
            >
              {submitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                t('publishReport.submit')
              )}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
