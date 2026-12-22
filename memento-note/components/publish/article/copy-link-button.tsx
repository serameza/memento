'use client'

import { useState } from 'react'
import { Check, Link2 } from 'lucide-react'

export function CopyLinkButton({
  label,
  copiedLabel,
  className,
  iconOnly = false,
}: {
  label: string
  copiedLabel: string
  className?: string
  iconOnly?: boolean
}) {
  const [copied, setCopied] = useState(false)

  const onCopy = async () => {
    const url = window.location.href.split('#')[0]
    let ok = false
    try {
      await navigator.clipboard.writeText(url)
      ok = true
    } catch {
      // insecure origin or denied permission: old-fashioned selection copy
      const field = document.createElement('textarea')
      field.value = url
      field.setAttribute('readonly', '')
      field.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
      document.body.appendChild(field)
      field.select()
      try {
        ok = document.execCommand('copy')
      } catch {
        ok = false
      }
      field.remove()
    }
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    }
  }

  const text = copied ? copiedLabel : label
  return (
    <button
      type="button"
      onClick={() => void onCopy()}
      className={className}
      aria-label={text}
      title={text}
    >
      {copied ? (
        <Check size={14} strokeWidth={2.25} aria-hidden="true" />
      ) : (
        <Link2 size={14} strokeWidth={2.25} aria-hidden="true" />
      )}
      {iconOnly ? (
        <span className="article-sr-only" aria-live="polite">
          {text}
        </span>
      ) : (
        <span aria-live="polite">{text}</span>
      )}
    </button>
  )
}
