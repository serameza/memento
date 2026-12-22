import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium whitespace-normal transition-[color,background-color,border-color,opacity] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/40',
        outline:
          'border border-border bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'text-foreground/80 hover:bg-accent hover:text-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
        /** Main call to action of a view: near-black pill (maquette « Papier vivant »). */
        ink: 'rounded-full bg-foreground text-background hover:bg-foreground/85',
        /** AI action: soft teal pill, never the user's accent. */
        ai: 'rounded-full border border-ai/20 bg-ai-soft text-ai hover:border-ai/35',
      },
      size: {
        default: 'min-h-8 h-auto px-3 py-1.5 has-[>svg]:px-2.5',
        xs: "min-h-6 h-auto gap-1 px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: 'min-h-7 h-auto gap-1.5 px-2.5 has-[>svg]:px-2',
        lg: 'min-h-9 h-auto px-4 text-sm has-[>svg]:px-3',
        icon: 'size-8 shrink-0',
        'icon-xs': "size-6 shrink-0 [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-7 shrink-0',
        'icon-lg': 'size-9 shrink-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
