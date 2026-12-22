import { ReportForm } from '@/components/publish/report-form'
import { getServerTranslator } from '@/lib/i18n/server-translator'

export async function generateMetadata() {
  const t = await getServerTranslator()
  return { title: `${t('publishReport.title')} — Memento`, robots: { index: false, follow: false } }
}

export default async function SiteReportPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return <ReportForm target={{ kind: 'site', slug }} />
}
