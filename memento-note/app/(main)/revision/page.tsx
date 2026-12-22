'use client'

import dynamic from 'next/dynamic'

const RevisionView = dynamic(
  () => import('@/components/flashcards/revision-view').then((m) => m.RevisionView),
  { ssr: false },
)

export default function RevisionPage() {
  return (
    <div className="h-full min-h-0 flex flex-col">
      <RevisionView />
    </div>
  )
}
