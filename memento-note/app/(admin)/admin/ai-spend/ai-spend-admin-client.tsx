'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { SettingsGroup } from '@/components/settings/settings-rows'
import {
  AdminFigures,
  AdminHeader,
  AdminPage,
  AdminTable,
  adminChip,
  adminInputClass,
  adminMono,
  adminTd,
  adminTh,
  adminTr,
} from '@/components/admin-ui'
import { saveAiModelPrice } from '@/app/actions/admin-ai-spend'
import { priceKey, type ModelPrice } from '@/lib/ai/usage/prices'
import type { AiSpendReport, SpendModelRow } from '@/lib/ai/usage/spend'

const end = 'text-end'

/** Price fields of one model; saved on their own, the cost is recomputed by the server. */
function PriceCell({ row }: { row: SpendModelRow }) {
  const { t } = useLanguage()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const audio = row.kind === 'audio'
  const initial = (v: number | undefined) => (v === undefined ? '' : String(v))
  const [input, setInput] = useState(initial(audio ? row.price?.minute : row.price?.input))
  const [output, setOutput] = useState(initial(row.price?.output))
  const dirty =
    input !== initial(audio ? row.price?.minute : row.price?.input) ||
    (!audio && output !== initial(row.price?.output))

  const save = () => {
    const parse = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')))
    const price: ModelPrice = audio
      ? { minute: parse(input) }
      : { input: parse(input), output: parse(output) }
    if (Object.values(price).some((v) => v !== undefined && (!Number.isFinite(v) || v < 0))) {
      toast.error(t('admin.aiSpend.priceInvalid'))
      return
    }
    startTransition(async () => {
      try {
        await saveAiModelPrice(priceKey(row.provider, row.model), price)
        toast.success(t('admin.aiSpend.priceSaved'))
        router.refresh()
      } catch {
        toast.error(t('admin.aiSpend.priceFailed'))
      }
    })
  }

  const field = cn(adminInputClass, 'w-20 text-end font-mono text-xs tabular-nums')
  const label = `${row.provider} ${row.model}`
  return (
    <div className="flex items-center justify-end gap-1.5">
      <input
        className={field}
        inputMode="decimal"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="—"
        aria-label={`${label} · ${t(audio ? 'admin.aiSpend.pricePerMinute' : 'admin.aiSpend.priceInput')}`}
      />
      {audio ? null : row.kind === 'embedding' ? null : (
        <input
          className={field}
          inputMode="decimal"
          value={output}
          onChange={(e) => setOutput(e.target.value)}
          placeholder="—"
          aria-label={`${label} · ${t('admin.aiSpend.priceOutput')}`}
        />
      )}
      {dirty ? (
        <Button
          type="button"
          variant="ink"
          size="sm"
          className="h-8 px-3"
          disabled={pending}
          onClick={save}
        >
          {t('general.save')}
        </Button>
      ) : null}
    </div>
  )
}

export function AiSpendAdminClient({ report }: { report: AiSpendReport }) {
  const { t, language } = useLanguage()
  const router = useRouter()
  const nf = new Intl.NumberFormat(language)
  const fmt = (n: number) => nf.format(n)
  const usd = (n: number, digits = 2) =>
    new Intl.NumberFormat(language, {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: digits,
      maximumFractionDigits: n > 0 && n < 0.01 ? 4 : digits,
    }).format(n)
  const month = (period: string) =>
    new Date(`${period}-01T00:00:00Z`).toLocaleDateString(language, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })

  const { totals } = report
  const empty = totals.calls === 0
  const unattributed = report.features.find((f) => f.feature === null)

  const intro = empty
    ? t('admin.aiSpend.introEmpty', { month: month(report.period) })
    : t('admin.aiSpend.intro', {
        month: month(report.period),
        cost: usd(totals.cost),
        calls: fmt(totals.calls),
      })

  const kindLabel = (kind: string) => t(`admin.aiSpend.kind.${kind}`)
  const sourceLabel = (row: SpendModelRow) =>
    row.byokCalls === row.calls
      ? t('admin.aiSpend.source.byok')
      : t(`admin.aiSpend.source.${row.priceSource}`)

  return (
    <AdminPage>
      <AdminHeader
        title={t('admin.aiSpend.title')}
        intro={intro}
        meta={
          <span className="max-w-[72ch]">
            {report.recordingSince
              ? t('admin.aiSpend.since', {
                  date: new Date(report.recordingSince).toLocaleDateString(language),
                })
              : t('admin.aiSpend.sinceNever')}{' '}
            {t('admin.aiSpend.subtitle')}
          </span>
        }
      />

      <div
        className="mb-8 flex flex-wrap gap-2"
        role="group"
        aria-label={t('admin.aiSpend.periodLabel')}
      >
        {report.periods.map((p) => (
          <button
            key={p}
            type="button"
            className={adminChip(p === report.period)}
            aria-pressed={p === report.period}
            onClick={() => router.push(`/admin/ai-spend?period=${p}`)}
          >
            {month(p)}
          </button>
        ))}
      </div>

      <div className="space-y-14">
        <AdminFigures
          items={[
            {
              key: 'cost',
              value: usd(totals.cost),
              label: t('admin.aiSpend.figures.cost'),
              hint:
                totals.unpricedCalls > 0
                  ? t('admin.aiSpend.figures.unpriced', { count: fmt(totals.unpricedCalls) })
                  : undefined,
            },
            {
              key: 'calls',
              value: fmt(totals.calls),
              label: t('admin.aiSpend.figures.calls'),
              hint:
                totals.failed > 0
                  ? t('admin.aiSpend.figures.failed', { count: fmt(totals.failed) })
                  : undefined,
            },
            { key: 'in', value: fmt(totals.inputTokens), label: t('admin.aiSpend.figures.input') },
            {
              key: 'out',
              value: fmt(totals.outputTokens),
              label: t('admin.aiSpend.figures.output'),
            },
          ]}
        />

        <SettingsGroup
          bare
          title={t('admin.aiSpend.modelsTitle')}
          description={t('admin.aiSpend.modelsHint')}
        >
          <AdminTable tableClassName="min-w-[52rem]">
            <thead>
              <tr>
                <th scope="col" className={adminTh}>
                  {t('admin.aiSpend.col.model')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.calls')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.input')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.output')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.price')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.cost')}
                </th>
              </tr>
            </thead>
            <tbody>
              {report.models.length === 0 ? (
                <tr className={adminTr}>
                  <td colSpan={6} className={cn(adminTd, 'text-muted-foreground')}>
                    {t('admin.aiSpend.empty')}
                  </td>
                </tr>
              ) : (
                report.models.map((m) => (
                  <tr key={`${m.provider}/${m.model}/${m.kind}`} className={adminTr}>
                    <td className={adminTd}>
                      <div className="font-mono text-xs text-foreground">{m.model}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {m.provider} · {kindLabel(m.kind)} · {sourceLabel(m)}
                      </div>
                    </td>
                    <td className={cn(adminTd, adminMono, end, 'text-foreground')}>
                      {fmt(m.calls)}
                    </td>
                    <td className={cn(adminTd, adminMono, end)}>
                      {m.kind === 'audio'
                        ? t('admin.aiSpend.minutes', {
                            count: fmt(Math.round(m.audioSeconds / 60)),
                          })
                        : fmt(m.inputTokens)}
                    </td>
                    <td className={cn(adminTd, adminMono, end)}>
                      {m.kind === 'text' ? fmt(m.outputTokens) : ''}
                    </td>
                    <td className={cn(adminTd, end)}>
                      <PriceCell key={JSON.stringify(m.price)} row={m} />
                    </td>
                    <td
                      className={cn(
                        adminTd,
                        adminMono,
                        end,
                        m.cost === null ? 'text-destructive' : 'text-foreground',
                      )}
                    >
                      {m.cost === null ? t('admin.aiSpend.priceMissing') : usd(m.cost)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </AdminTable>
        </SettingsGroup>

        <SettingsGroup
          bare
          title={t('admin.aiSpend.featuresTitle')}
          description={t('admin.aiSpend.featuresHint')}
        >
          <AdminTable tableClassName="min-w-[44rem]">
            <thead>
              <tr>
                <th scope="col" className={adminTh}>
                  {t('admin.aiSpend.col.feature')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.calls')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.tokens')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.cost')}
                </th>
              </tr>
            </thead>
            <tbody>
              {report.features.length === 0 ? (
                <tr className={adminTr}>
                  <td colSpan={4} className={cn(adminTd, 'text-muted-foreground')}>
                    {t('admin.aiSpend.empty')}
                  </td>
                </tr>
              ) : (
                report.features.map((f) => (
                  <tr key={f.feature ?? '—'} className={adminTr}>
                    <td
                      className={cn(
                        adminTd,
                        f.feature ? 'font-mono text-xs text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {f.feature ?? t('admin.aiSpend.unattributed')}
                    </td>
                    <td className={cn(adminTd, adminMono, end, 'text-foreground')}>
                      {fmt(f.calls)}
                    </td>
                    <td className={cn(adminTd, adminMono, end)}>
                      {fmt(f.inputTokens + f.outputTokens)}
                    </td>
                    <td className={cn(adminTd, adminMono, end, 'text-foreground')}>
                      {usd(f.cost)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </AdminTable>
          {unattributed && unattributed.calls > 0 ? (
            <p className="mt-3 max-w-[72ch] text-xs leading-relaxed text-muted-foreground">
              {t('admin.aiSpend.unattributedHint')}
            </p>
          ) : null}
        </SettingsGroup>

        <SettingsGroup
          bare
          title={t('admin.aiSpend.usersTitle')}
          description={t('admin.aiSpend.usersHint')}
        >
          <AdminTable tableClassName="min-w-[44rem]">
            <thead>
              <tr>
                <th scope="col" className={adminTh}>
                  {t('admin.aiSpend.col.account')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.calls')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.tokens')}
                </th>
                <th scope="col" className={cn(adminTh, end)}>
                  {t('admin.aiSpend.col.cost')}
                </th>
              </tr>
            </thead>
            <tbody>
              {report.users.length === 0 ? (
                <tr className={adminTr}>
                  <td colSpan={4} className={cn(adminTd, 'text-muted-foreground')}>
                    {t('admin.aiSpend.empty')}
                  </td>
                </tr>
              ) : (
                report.users.map((u) => (
                  <tr key={u.userId ?? '—'} className={adminTr}>
                    <td
                      className={cn(
                        adminTd,
                        u.userId ? 'text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {u.userId
                        ? (u.email ?? t('admin.aiSpend.deletedAccount'))
                        : t('admin.aiSpend.unattributed')}
                    </td>
                    <td className={cn(adminTd, adminMono, end, 'text-foreground')}>
                      {fmt(u.calls)}
                    </td>
                    <td className={cn(adminTd, adminMono, end)}>
                      {fmt(u.inputTokens + u.outputTokens)}
                    </td>
                    <td className={cn(adminTd, adminMono, end, 'text-foreground')}>
                      {usd(u.cost)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </AdminTable>
        </SettingsGroup>
      </div>
    </AdminPage>
  )
}
