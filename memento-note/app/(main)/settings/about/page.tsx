'use client'

import { useEffect, useState } from 'react'
import { Check, ExternalLink } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import Link from 'next/link'
import { SettingsGroup, SettingsRow } from '@/components/settings/settings-rows'
import { SOURCE_CODE_URL, SUPPORT_URL } from '@/lib/project-links'

export default function AboutSettingsPage() {
  const { t } = useLanguage()
  const [build, setBuild] = useState<{ version: string; commit: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/build-info', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { version: string; commit: string } | null) => {
        if (!cancelled) setBuild(data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const features = [
    t('about.features.titleSuggestions'),
    t('about.features.semanticSearch'),
    t('about.features.paragraphReformulation'),
    t('about.features.memoryEcho'),
    t('about.features.notebookOrganization'),
    t('about.features.dragDrop'),
    t('about.features.labelSystem'),
  ]

  const InfoRow = ({ label, value }: { label: string; value: string }) => (
    <SettingsRow
      label={<span className="font-normal text-muted-foreground">{label}</span>}
      control={<span className="font-mono text-xs text-foreground tabular-nums">{value}</span>}
      className="py-3"
    />
  )

  const links = [
    {
      key: 'guide',
      label: t('about.links.guide'),
      description: t('about.links.guideDesc'),
      href: '/help',
    },
    {
      key: 'report',
      label: t('about.links.reportIssue'),
      description: t('about.links.reportIssueDesc'),
      href: SOURCE_CODE_URL && `${SOURCE_CODE_URL}/issues`,
    },
    {
      key: 'updates',
      label: t('about.links.updates'),
      description: t('about.links.updatesDesc'),
      href: SOURCE_CODE_URL && `${SOURCE_CODE_URL}/releases`,
    },
    {
      key: 'source',
      label: t('about.links.source'),
      description: t('about.links.sourceDesc'),
      href: SOURCE_CODE_URL,
    },
    {
      key: 'support',
      label: t('about.links.support'),
      description: t('about.links.supportDesc'),
      href: SUPPORT_URL,
    },
  ].filter((link) => link.href)

  return (
    <div className="space-y-12">
      <SettingsGroup title={t('about.appName')} description={t('about.appDescription')}>
        <InfoRow label={t('about.version')} value={build?.version ?? '…'} />
        {build && build.commit !== 'unknown' ? (
          <InfoRow label={t('about.commit')} value={build.commit.slice(0, 7)} />
        ) : null}
      </SettingsGroup>

      <SettingsGroup
        title={t('about.features.title')}
        description={t('about.features.description')}
      >
        <ul className="grid gap-x-6 py-3 sm:grid-cols-2">
          {features.map((feature) => (
            <li key={feature} className="flex items-start gap-2 py-1.5 text-[13px] text-foreground">
              <Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              {feature}
            </li>
          ))}
        </ul>
      </SettingsGroup>

      {links.length > 0 ? (
        <SettingsGroup title={t('about.links.title')}>
          {links.map((link) => (
            <SettingsRow
              key={link.key}
              label={
                <Link
                  href={link.href}
                  className="inline-flex items-center gap-1.5 text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {link.label}
                  <ExternalLink aria-hidden className="size-3.5 text-muted-foreground" />
                </Link>
              }
              description={link.description}
            />
          ))}
        </SettingsGroup>
      ) : null}
    </div>
  )
}
