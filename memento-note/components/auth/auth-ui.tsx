'use client'

import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** Building blocks of the sign-in, sign-up and password pages. */

export function AuthHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-8">
      <h1 className="font-serif text-[40px] font-normal leading-[1.05] tracking-[-0.022em]">
        {title}
      </h1>
      {description && (
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{description}</p>
      )}
    </div>
  )
}

export function AuthField({
  label,
  id,
  action,
  hint,
  ...input
}: {
  label: string
  id: string
  /** Shown at the end of the label line, such as « Forgot? ». */
  action?: React.ReactNode
  hint?: string
} & React.ComponentProps<'input'>) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-[13px] font-medium">
          {label}
        </label>
        {action}
      </div>
      <Input
        id={id}
        name={id}
        className="h-11 rounded-lg bg-card px-3.5 text-[15px]"
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}

export function AuthSubmit({
  pending,
  children,
  ...button
}: { pending?: boolean } & React.ComponentProps<'button'>) {
  return (
    <Button
      type="submit"
      variant="ink"
      disabled={pending}
      aria-busy={pending}
      className="h-11 w-full text-[15px]"
      {...button}
    >
      {pending && <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />}
      {children}
    </Button>
  )
}

export function AuthLink({ className, ...link }: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        'rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
      {...link}
    />
  )
}

/** Line under the form, such as « No account yet? Create an account ». */
export function AuthFooter({ children }: { children: React.ReactNode }) {
  return <p className="mt-8 text-sm text-muted-foreground">{children}</p>
}

export function AuthDivider({ label }: { label: string }) {
  return (
    <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {label}
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}

export function AuthMessage({
  tone,
  children,
}: {
  tone: 'error' | 'success' | 'warning'
  children: React.ReactNode
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'mb-5 rounded-lg border px-3.5 py-3 text-sm',
        tone === 'error' && 'border-destructive/30 bg-destructive/5 text-destructive',
        tone === 'success' && 'border-success/30 bg-success/5 text-success',
        tone === 'warning' && 'border-warning/30 bg-warning/5 text-warning',
      )}
    >
      {children}
    </div>
  )
}
