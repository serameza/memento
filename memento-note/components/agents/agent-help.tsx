'use client'

/**
 * Agent Help Modal
 * Rich contextual help guide for the Agents page.
 * Collapsible sections with Markdown content inside each.
 */

import { ChevronRight } from 'lucide-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'

interface AgentHelpProps {
  open: boolean
  onClose: () => void
}

const SECTIONS = [
  { key: 'whatIsAgent', defaultOpen: true },
  { key: 'howToUse', defaultOpen: false },
  { key: 'types', defaultOpen: false },
  { key: 'advanced', defaultOpen: false },
  { key: 'tools', defaultOpen: false },
  { key: 'frequency', defaultOpen: false },
  { key: 'targetNotebook', defaultOpen: false },
  { key: 'templates', defaultOpen: false },
  { key: 'tips', defaultOpen: false },
] as const

export function AgentHelp({ open, onClose }: AgentHelpProps) {
  const { t } = useLanguage()

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-border px-6 py-4 text-start">
          <DialogTitle>{t('agents.help.title')}</DialogTitle>
          <DialogDescription className="sr-only">{t('agents.subtitle')}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-1">
          {SECTIONS.map((section) => (
            <details
              key={section.key}
              open={section.defaultOpen}
              className="group border-b border-border last:border-b-0"
            >
              <summary className="flex cursor-pointer select-none list-none items-center gap-2 rounded-sm py-3 text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-90 rtl:-scale-x-100 rtl:group-open:-rotate-90 motion-reduce:transition-none"
                  aria-hidden
                />
                {t(`agents.help.${section.key}`)}
              </summary>
              <div
                className="prose prose-sm max-w-none pb-4 ps-5.5 dark:prose-invert
                prose-headings:font-medium prose-headings:text-foreground
                prose-h3:text-sm prose-h3:mt-3 prose-h3:mb-1
                prose-p:leading-relaxed prose-p:text-muted-foreground prose-p:my-1.5
                prose-li:text-muted-foreground prose-li:my-0.5
                prose-strong:text-foreground prose-strong:font-medium
                prose-code:font-mono prose-code:text-foreground prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-xs prose-code:font-normal prose-code:before:content-none prose-code:after:content-none
                prose-ul:my-2 prose-ol:my-2
                prose-hr:border-border
                prose-table:text-xs
                prose-th:text-start prose-th:font-medium prose-th:text-foreground prose-th:py-1 prose-th:pe-3
                prose-td:text-muted-foreground prose-td:py-1 prose-td:pe-3
                prose-blockquote:border-border prose-blockquote:text-muted-foreground prose-blockquote:font-normal
              "
              >
                <Markdown remarkPlugins={[remarkGfm]}>
                  {t(`agents.help.${section.key}Content`)}
                </Markdown>
              </div>
            </details>
          ))}
        </div>

        <DialogFooter className="border-t border-border px-6 py-3">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('agents.help.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
