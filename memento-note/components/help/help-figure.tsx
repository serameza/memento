'use client'

import { useRef } from 'react'
import { X } from 'lucide-react'
import type { HelpImage } from '@/lib/help/images'

/** A screenshot of the guide with its caption. A click shows it as large as the screen allows. */
export function HelpFigure({
  image,
  alt,
  caption,
  enlargeLabel,
  closeLabel,
}: {
  image: HelpImage
  alt: string
  caption?: string
  enlargeLabel: string
  closeLabel: string
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { src, width, height } = image

  return (
    <figure className="min-w-0">
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        aria-label={enlargeLabel}
        className="block max-w-full cursor-zoom-in overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
      >
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
          className="block h-auto max-w-full"
        />
      </button>
      {caption ? (
        <figcaption className="mt-2.5 text-[13px] leading-relaxed text-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
      <dialog
        ref={dialogRef}
        aria-label={alt}
        onClick={() => dialogRef.current?.close()}
        className="m-auto max-h-[94dvh] max-w-[96vw] cursor-zoom-out overflow-visible bg-transparent p-0 backdrop:bg-black/70"
      >
        <img
          src={src}
          alt={alt}
          loading="lazy"
          className="block max-h-[94dvh] max-w-[96vw] rounded-lg object-contain"
        />
        <button
          type="button"
          aria-label={closeLabel}
          className="absolute end-3 top-3 flex size-9 items-center justify-center rounded-full bg-foreground text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" aria-hidden />
        </button>
      </dialog>
    </figure>
  )
}
