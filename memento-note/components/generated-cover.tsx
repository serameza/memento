import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import { hashString, type NotebookHue } from '@/lib/theme/notebook-colors'

/**
 * Geometric cover drawn in a notebook's hue.
 * Deterministic: the same seed always gives the same composition, so a note or notebook
 * keeps its cover. Used where there is no real image; a real image always wins.
 * Fills its box (`preserveAspectRatio slice`): size it with the wrapper / className.
 */
export function GeneratedCover({
  seed,
  hue,
  className,
  label,
  square = false,
  band = false,
}: {
  seed: string
  hue: NotebookHue
  className?: string
  /** Accessible name; omit for a purely decorative cover. */
  label?: string
  /** Thumbnail (≤ 64 px): a centred composition that reads at small size. */
  square?: boolean
  /** Thin strip (≈ 56–80 px tall) at the top of a tile: a light composition on the trailing side. */
  band?: boolean
}) {
  const variant = hashString(seed) % 5
  const shift = (hashString(seed + ':x') % 60) - 30
  const style = { '--cg': hue.soft, '--cgd': hue.softDark } as CSSProperties
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }

  if (band) {
    return (
      <svg
        viewBox="0 0 400 72"
        preserveAspectRatio="xMaxYMid slice"
        className={cn('block h-full w-full rtl:-scale-x-100', className)}
        style={style}
        {...a11y}
      >
        <rect width="400" height="72" className="fill-[var(--cg)] dark:fill-[var(--cgd)]" />
        <path
          d={`M0 ${48 + shift / 6} C 90 ${30 + shift / 4}, 200 66, 400 ${34 - shift / 6}`}
          fill="none"
          stroke={hue.mid}
          strokeWidth="2"
          opacity="0.7"
        />
        {variant === 0 && (
          <>
            <circle cx="350" cy="36" r="22" fill={hue.solid} />
            <circle cx="350" cy="36" r="10" className="fill-[var(--cg)] dark:fill-[var(--cgd)]" />
          </>
        )}
        {variant === 1 && (
          <>
            <rect x="314" y="38" width="12" height="22" rx="3" fill={hue.solid} />
            <rect x="332" y="26" width="12" height="34" rx="3" fill={hue.mid} />
            <rect x="350" y="14" width="12" height="46" rx="3" fill={hue.deep} />
          </>
        )}
        {variant === 2 && <circle cx="352" cy="30" r="14" fill={hue.solid} />}
        {variant === 3 && (
          <>
            <circle cx="372" cy="72" r="40" fill="none" stroke={hue.solid} strokeWidth="8" />
            <circle cx="372" cy="72" r="20" fill="none" stroke={hue.mid} strokeWidth="8" />
          </>
        )}
        {variant === 4 && (
          <>
            <rect x="318" y="20" width="32" height="32" rx="9" fill={hue.solid} />
            <circle cx="372" cy="36" r="13" fill="none" stroke={hue.mid} strokeWidth="6" />
          </>
        )}
      </svg>
    )
  }

  if (square) {
    return (
      <svg
        viewBox="0 0 100 100"
        className={cn('block h-full w-full', className)}
        style={style}
        {...a11y}
      >
        <rect width="100" height="100" className="fill-[var(--cg)] dark:fill-[var(--cgd)]" />
        {variant === 0 && (
          <>
            <circle cx="50" cy="56" r="30" fill={hue.solid} />
            <circle cx="50" cy="56" r="14" className="fill-[var(--cg)] dark:fill-[var(--cgd)]" />
          </>
        )}
        {variant === 1 && (
          <>
            <rect x="18" y="52" width="16" height="30" rx="3" fill={hue.solid} />
            <rect x="42" y="36" width="16" height="46" rx="3" fill={hue.mid} />
            <rect x="66" y="20" width="16" height="62" rx="3" fill={hue.deep} />
          </>
        )}
        {variant === 2 && (
          <>
            <path d="M0 70 C 30 50, 60 88, 100 58 L100 100 L0 100 Z" fill={hue.mid} opacity="0.8" />
            <circle cx="34" cy="34" r="14" fill={hue.solid} />
          </>
        )}
        {variant === 3 && (
          <>
            <circle cx="22" cy="100" r="58" fill="none" stroke={hue.solid} strokeWidth="12" />
            <circle cx="22" cy="100" r="30" fill="none" stroke={hue.mid} strokeWidth="12" />
          </>
        )}
        {variant === 4 && <rect x="24" y="24" width="52" height="52" rx="14" fill={hue.solid} />}
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMid slice"
      className={cn('block h-full w-full', className)}
      style={style}
      {...a11y}
    >
      <rect width="320" height="180" className="fill-[var(--cg)] dark:fill-[var(--cgd)]" />
      {variant === 0 && (
        <>
          <circle cx={236 + shift / 2} cy="100" r="64" fill={hue.solid} />
          <circle
            cx={236 + shift / 2}
            cy="100"
            r="33"
            className="fill-[var(--cg)] dark:fill-[var(--cgd)]"
          />
          <path
            d="M28 52h116M28 74h84M28 96h100"
            stroke={hue.deep}
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.5"
          />
        </>
      )}
      {variant === 1 && (
        <>
          <rect x="34" y="104" width="36" height="46" rx="5" fill={hue.solid} />
          <rect x="82" y="76" width="36" height="74" rx="5" fill={hue.mid} />
          <rect x="130" y="50" width="36" height="100" rx="5" fill={hue.deep} />
          <path
            d={`M190 148c22-48 46-74 ${100 + shift / 3}-90`}
            stroke={hue.deep}
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
          />
        </>
      )}
      {variant === 2 && (
        <>
          <path
            d={`M0 126 C 90 ${84 + shift / 2}, 180 168, 320 96 L320 180 L0 180 Z`}
            fill={hue.mid}
            opacity="0.75"
          />
          <circle cx={84 + shift} cy="62" r="26" fill={hue.solid} />
        </>
      )}
      {variant === 3 && (
        <>
          <circle cx="92" cy="180" r="96" fill="none" stroke={hue.solid} strokeWidth="14" />
          <circle cx="92" cy="180" r="56" fill="none" stroke={hue.mid} strokeWidth="14" />
          <rect x="196" y={40 + shift / 3} width="92" height="14" rx="7" fill={hue.solid} />
          <rect x="196" y={64 + shift / 3} width="62" height="14" rx="7" fill={hue.mid} />
        </>
      )}
      {variant === 4 && (
        <>
          <circle cx="78" cy="92" r="40" fill={hue.solid} />
          <rect x="132" y="52" width="80" height="80" rx="16" fill={hue.mid} />
          <circle cx="262" cy="92" r="34" fill="none" stroke={hue.solid} strokeWidth="10" />
        </>
      )}
    </svg>
  )
}

/** Square notebook tile with its initial, in the notebook hue. */
export function NotebookTile({
  name,
  hue,
  size = 40,
  className,
}: {
  name: string
  hue: NotebookHue
  size?: number
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn('flex shrink-0 items-center justify-center font-serif text-white', className)}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size / 4),
        background: hue.solid,
        fontSize: Math.round(size * 0.52),
        lineHeight: 1,
      }}
    >
      {name.trim().charAt(0).toUpperCase() || '·'}
    </span>
  )
}
