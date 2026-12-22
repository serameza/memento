import { Suspense } from 'react'
import { BrainstormPage } from '@/components/brainstorm/brainstorm-page'

export default function BrainstormRoute() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center" aria-busy="true">
          <div className="size-5 animate-spin rounded-full border-2 border-border border-t-foreground motion-reduce:animate-none" />
        </div>
      }
    >
      <BrainstormPage />
    </Suspense>
  )
}
