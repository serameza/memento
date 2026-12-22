'use client'

import { useId } from 'react'
import { useLanguage } from '@/lib/i18n'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { META_LIMITS } from '@/lib/publish/published-meta'
import { cn } from '@/lib/utils'

function Counter({ count, max, soft }: { count: number; max: number; soft?: number }) {
  const over = count > max
  const short = soft !== undefined && count > 0 && count < soft
  return (
    <span
      className={cn(
        'font-mono text-[10px] tabular-nums',
        over ? 'text-destructive' : short ? 'text-warning' : 'text-muted-foreground',
      )}
    >
      {count}/{max}
    </span>
  )
}

/** How a search result looks: the address, the title cut where Google cuts it, the description. */
function SnippetPreview({
  host,
  slug,
  title,
  description,
}: {
  host: string
  slug: string
  title: string
  description: string
}) {
  const { t } = useLanguage()
  const clip = (text: string, max: number) =>
    Array.from(text).length > max ? `${Array.from(text).slice(0, max).join('').trimEnd()}…` : text
  return (
    <div className="rounded-lg border border-border bg-background p-3.5" dir="ltr">
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">
        {t('publishDialog.seoSnippet')}
      </p>
      <p className="truncate text-xs text-[#4d5156] dark:text-[#bdc1c6]">
        {host} › p › {slug || '…'}
      </p>
      <p className="mt-0.5 text-[17px] leading-snug text-[#1a0dab] dark:text-[#8ab4f8]">
        {clip(title, 60) || '…'}
      </p>
      <p className="mt-0.5 text-[13px] leading-snug text-[#4d5156] dark:text-[#bdc1c6]">
        {clip(description, 160)}
      </p>
    </div>
  )
}

export function SeoSection({
  indexable,
  onIndexableChange,
  seoTitle,
  onSeoTitleChange,
  seoDescription,
  onSeoDescriptionChange,
  titlePlaceholder,
  descriptionPlaceholder,
  slug,
  disabled,
  toggleOnly = false,
  hintKeys = { on: 'publishDialog.seoIndexableOn', off: 'publishDialog.seoIndexableOff' },
}: {
  indexable: boolean
  onIndexableChange: (value: boolean) => void
  seoTitle: string
  onSeoTitleChange: (value: string) => void
  seoDescription: string
  onSeoDescriptionChange: (value: string) => void
  titlePlaceholder: string
  descriptionPlaceholder: string
  slug: string
  disabled?: boolean
  /** Only the « visible in search engines » switch (a notebook site has no title/description of its own to tune). */
  toggleOnly?: boolean
  /** Translation keys of the sentence under the switch, on and off. */
  hintKeys?: { on: string; off: string }
}) {
  const { t } = useLanguage()
  const id = useId()
  const host = typeof window !== 'undefined' ? window.location.host : ''

  return (
    <div className="space-y-3.5">
      <div className="flex items-start gap-3">
        <Switch
          id={`${id}-index`}
          checked={indexable}
          onCheckedChange={onIndexableChange}
          disabled={disabled}
          className="mt-0.5"
        />
        <label htmlFor={`${id}-index`} className="min-w-0 flex-1 cursor-pointer">
          <span className="block text-[13px] font-medium leading-tight">
            {t('publishDialog.seoIndexable')}
          </span>
          <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
            {indexable ? t(hintKeys.on) : t(hintKeys.off)}
          </span>
        </label>
      </div>

      {indexable && !toggleOnly && (
        <>
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label htmlFor={`${id}-title`} className="text-xs font-medium">
                {t('publishDialog.seoTitleLabel')}
              </label>
              <Counter count={Array.from(seoTitle).length} max={META_LIMITS.seoTitle} />
            </div>
            <Input
              id={`${id}-title`}
              value={seoTitle}
              maxLength={META_LIMITS.seoTitle}
              placeholder={titlePlaceholder}
              disabled={disabled}
              onChange={(e) => onSeoTitleChange(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t('publishDialog.seoTitleHint')}
            </p>
          </div>
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label htmlFor={`${id}-desc`} className="text-xs font-medium">
                {t('publishDialog.seoDescriptionLabel')}
              </label>
              <Counter
                count={Array.from(seoDescription).length}
                max={META_LIMITS.seoDescription}
                soft={120}
              />
            </div>
            <Textarea
              id={`${id}-desc`}
              value={seoDescription}
              maxLength={META_LIMITS.seoDescription}
              placeholder={descriptionPlaceholder}
              disabled={disabled}
              rows={3}
              className="min-h-[4.5rem] resize-none text-[13px]"
              onChange={(e) => onSeoDescriptionChange(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t('publishDialog.seoDescriptionHint')}
            </p>
          </div>
          <SnippetPreview
            host={host}
            slug={slug}
            title={seoTitle || titlePlaceholder}
            description={seoDescription || descriptionPlaceholder}
          />
        </>
      )}
    </div>
  )
}
