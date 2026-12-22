'use client'

import { Plus, ChevronDown, Trash2, Pencil, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ViewHeader } from '@/components/view-header'
import { renameCanvas, deleteCanvas, createCanvas } from '@/app/actions/canvas-actions'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'

interface LabHeaderProps {
  canvases: any[]
  currentCanvasId: string | null
  onCreateCanvas: () => Promise<void>
}

/** What a space holds, read from the head of its stored data (no full parse). */
function canvasKind(data: unknown): 'slides' | 'pptx' | 'canvas' {
  if (typeof data !== 'string') return 'canvas'
  const m = /"type"\s*:\s*"(slides|pptx)"/.exec(data.slice(0, 240))
  return (m?.[1] as 'slides' | 'pptx' | undefined) ?? 'canvas'
}

export function LabHeader({ canvases, currentCanvasId }: LabHeaderProps) {
  const router = useRouter()
  const { t, language } = useLanguage()
  const [isPending, startTransition] = useTransition()
  const [isEditing, setIsEditing] = useState(false)

  const currentCanvas = canvases.find((c) => c.id === currentCanvasId)
  const kind = currentCanvas ? canvasKind(currentCanvas.data) : null
  const kindLabel =
    kind === 'slides'
      ? t('appViews.lab.kindSlides')
      : kind === 'pptx'
        ? t('appViews.lab.pptxFile')
        : t('appViews.lab.kindCanvas')

  const handleRename = async (id: string, newName: string) => {
    if (!newName || newName === currentCanvas?.name) {
      setIsEditing(false)
      return
    }

    try {
      await renameCanvas(id, newName)
      toast.success(t('labHeader.renamed'))
      router.refresh()
    } catch (e) {
      toast.error(t('labHeader.renameError'))
    }
    setIsEditing(false)
  }

  const handleCreate = async () => {
    startTransition(async () => {
      try {
        const newCanvas = await createCanvas(language)
        router.push(`/lab?id=${newCanvas.id}`)
        toast.success(t('labHeader.created'))
      } catch (e) {
        toast.error(t('labHeader.createFailed'))
      }
    })
  }

  const handleDelete = async (id: string, name: string) => {
    if (window.confirm(`${t('labHeader.deleteSpace')} "${name}" ?`)) {
      try {
        await deleteCanvas(id)
        toast.success(t('labHeader.deleted'))
        router.push('/lab')
        router.refresh()
      } catch (e) {
        toast.error(t('labHeader.deleteError'))
      }
    }
  }

  const pill = 'h-9 rounded-full px-3.5 font-normal'

  const spacesMenu =
    canvases.length > 0 ? (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className={pill} title={t('labHeader.currentProject')}>
            {t('labHeader.yourSpaces')}
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {canvases.length}
            </span>
            <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            {t('labHeader.yourSpaces')}
          </DropdownMenuLabel>
          <div className="max-h-80 overflow-y-auto">
            {canvases.map((c) => {
              const k = canvasKind(c.data)
              return (
                <div key={c.id} className="group/item relative flex items-center">
                  <DropdownMenuItem
                    className={cn(
                      'flex-1 cursor-pointer items-start gap-2 pe-9',
                      c.id === currentCanvasId && 'bg-accent',
                    )}
                    onClick={() => router.push(`/lab?id=${c.id}`)}
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-serif text-[15px] text-foreground">
                        {c.name}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {k === 'slides'
                          ? t('appViews.lab.kindSlides')
                          : k === 'pptx'
                            ? t('appViews.lab.pptxFile')
                            : t('appViews.lab.kindCanvas')}
                        {' · '}
                        {new Date(c.updatedAt).toLocaleDateString(language, {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                    </span>
                    {c.id === currentCanvasId && (
                      <Check className="mt-0.5 size-3.5 text-foreground" aria-hidden />
                    )}
                  </DropdownMenuItem>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('labHeader.deleteSpace')}
                    title={t('labHeader.deleteSpace')}
                    className={cn(
                      'absolute end-1 top-1/2 -translate-y-1/2 rounded-full text-muted-foreground opacity-0 transition-opacity duration-150 hover:text-destructive focus-visible:opacity-100 group-hover/item:opacity-100 motion-reduce:transition-none',
                      c.id === currentCanvasId && 'hidden',
                    )}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDelete(c.id, c.name)
                    }}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </Button>
                </div>
              )
            })}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    ) : null

  // Same header as the other views (ViewHeader): page title, actions on the end side, and the open space below.
  // "New space" is the only creation button; with no space yet, the empty state below carries it.
  return (
    <ViewHeader
      title={t('labHeader.title')}
      className="border-b border-border bg-background pb-5 md:pb-6"
      actions={
        canvases.length > 0 ? (
          <>
            {spacesMenu}
            <Button variant="ink" onClick={handleCreate} disabled={isPending} className="h-9 px-4">
              <Plus className="size-3.5" aria-hidden />
              {t('labHeader.newSpace')}
            </Button>
          </>
        ) : null
      }
    >
      {currentCanvas ? (
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {isEditing ? (
            <input
              autoFocus
              aria-label={t('labHeader.rename')}
              className="block w-full max-w-[560px] rounded-lg bg-transparent font-serif text-[24px] leading-[1.15] tracking-[-0.015em] text-foreground outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring"
              defaultValue={currentCanvas.name}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRename(currentCanvas.id, e.currentTarget.value)
                if (e.key === 'Escape') setIsEditing(false)
              }}
              onBlur={(e) => handleRename(currentCanvas.id, e.target.value)}
            />
          ) : (
            <p
              dir="auto"
              className="min-w-0 max-w-full truncate text-start font-serif text-[24px] leading-[1.15] tracking-[-0.015em] text-foreground"
            >
              {currentCanvas.name}
            </p>
          )}
          {!isEditing && (
            <>
              <span className="font-mono text-xs text-muted-foreground">
                {kindLabel}
                {' · '}
                {t('appViews.lab.updatedOn', {
                  date: new Date(currentCanvas.updatedAt).toLocaleDateString(language, {
                    day: 'numeric',
                    month: 'long',
                  }),
                })}
              </span>
              <span className="flex items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsEditing(true)}
                  className="size-8 rounded-full text-muted-foreground hover:text-foreground"
                  aria-label={t('labHeader.rename')}
                  title={t('labHeader.rename')}
                >
                  <Pencil className="size-3.5" aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(currentCanvas.id, currentCanvas.name)}
                  className="size-8 rounded-full text-muted-foreground hover:text-destructive"
                  aria-label={t('labHeader.deleteSpace')}
                  title={t('labHeader.deleteSpace')}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </Button>
              </span>
            </>
          )}
        </div>
      ) : null}
    </ViewHeader>
  )
}
