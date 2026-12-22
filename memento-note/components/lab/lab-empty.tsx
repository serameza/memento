'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { createCanvas } from '@/app/actions/canvas-actions'
import { useLanguage } from '@/lib/i18n'

/** No space yet (or the requested one is gone): one sentence, one action. */
export function LabEmpty() {
  const router = useRouter()
  const { t, language } = useLanguage()
  const [isPending, startTransition] = useTransition()

  const create = () =>
    startTransition(async () => {
      try {
        const canvas = await createCanvas(language)
        router.push(`/lab?id=${canvas.id}`)
      } catch {
        toast.error(t('labHeader.createFailed'))
      }
    })

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-surface-subtle bg-[radial-gradient(var(--border)_1px,transparent_1.2px)] px-6 [background-size:22px_22px]">
      <div className="max-w-md text-center">
        <h2 className="font-serif text-[30px] font-normal leading-[1.15] tracking-[-0.02em] text-foreground">
          {t('appViews.lab.emptyTitle')}
        </h2>
        <p className="mt-3 font-serif text-[18px] leading-[1.5] text-body-ink">
          {t('appViews.lab.emptyBody')}
        </p>
        <Button variant="ink" onClick={create} disabled={isPending} className="mt-6 h-9 px-4">
          <Plus className="size-3.5" />
          {t('labHeader.newSpace')}
        </Button>
      </div>
    </div>
  )
}
