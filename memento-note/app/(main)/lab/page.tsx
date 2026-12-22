import { Metadata } from 'next'
import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getCanvases, createCanvas } from '@/app/actions/canvas-actions'
import { LabHeader } from '@/components/lab/lab-header'
import { CanvasWrapper } from '@/components/lab/canvas-wrapper'
import { LabEmpty } from '@/components/lab/lab-empty'
import { withCurrentSlideRendering } from '@/lib/slides/stored'
import { getServerTranslator } from '@/lib/i18n/server-translator'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerTranslator()
  return { title: `${t('nav.lab')} | Memento`, description: t('lab.metaDescription') }
}

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function LabPage(props: {
  searchParams: Promise<{ id?: string; canvas?: string }>
}) {
  const searchParams = await props.searchParams
  /** Canonical param is id; notifications / older UI used canvas= */
  const requestedId = searchParams.id ?? searchParams.canvas

  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const canvases = await getCanvases()

  // A stale id (deleted space, old link) falls back to the latest space.
  const currentCanvas =
    (requestedId ? canvases.find((c) => c.id === requestedId) : undefined) ?? canvases[0]
  const currentCanvasId = currentCanvas?.id

  // Wrapper for server action creation
  async function handleCreate() {
    'use server'
    const newCanvas = await createCanvas()
    redirect(`/lab?id=${newCanvas.id}`)
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <LabHeader
        canvases={canvases}
        currentCanvasId={currentCanvasId ?? null}
        onCreateCanvas={handleCreate}
      />

      <div className="relative min-h-0 flex-1">
        {currentCanvas ? (
          <CanvasWrapper
            key={currentCanvas.id}
            canvasId={currentCanvas.id}
            name={currentCanvas.name}
            initialData={withCurrentSlideRendering(currentCanvas.data, currentCanvas.name)}
          />
        ) : (
          <LabEmpty />
        )}
      </div>
    </div>
  )
}
