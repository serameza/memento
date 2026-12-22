'use client'

import React from 'react'
import { PresenceUser } from '@/hooks/use-brainstorm-socket'
import { personHue } from '@/components/brainstorm/branch-colors'

function Cursor({ x, y, name, color }: { x: number; y: number; name: string; color: string }) {
  return (
    <div
      className="pointer-events-none absolute start-0 top-0 z-30 flex items-start gap-1 transition-transform duration-75 ease-out motion-reduce:transition-none"
      style={{ transform: `translate(${x}px, ${y}px)`, left: 0 }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
        <path d="M3 2l7 19 2.5-8.5L21 10z" fill={color} />
      </svg>
      <span
        className="mt-3 whitespace-nowrap rounded-full px-2 py-px text-xs font-medium text-white"
        style={{ backgroundColor: color }}
      >
        {name}
      </span>
    </div>
  )
}

/**
 * Other participants' cursors, in canvas coordinates (seed card = 0,0), so everyone points
 * at the same idea whatever their scroll or zoom. `offset` maps them into the world.
 */
export function LiveCursors({
  others,
  offset = { x: 0, y: 0 },
}: {
  others: PresenceUser[]
  offset?: { x: number; y: number }
}) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-30">
      {others.map((user) => {
        if (!user.cursor) return null
        return (
          <Cursor
            key={user.userId}
            x={user.cursor.x + offset.x}
            y={user.cursor.y + offset.y}
            name={user.name}
            color={personHue(user.userId).solid}
          />
        )
      })}
    </div>
  )
}

/** Overlapping initials of the people in the session (current user first). */
export function PresenceAvatars({
  people,
  label,
  max = 5,
}: {
  people: { id: string; name: string; online?: boolean }[]
  label: string
  max?: number
}) {
  if (people.length === 0) return null
  const shown = people.slice(0, max)
  return (
    <div role="img" aria-label={label} title={label} className="flex items-center">
      {shown.map((p, i) => {
        const hue = personHue(p.id)
        return (
          <span
            key={p.id}
            className="relative flex size-[30px] items-center justify-center rounded-full border-2 border-background bg-[var(--av)] text-xs font-semibold text-[var(--avt)] dark:bg-[var(--avd)] dark:text-[var(--avm)]"
            style={
              {
                '--av': hue.soft,
                '--avd': hue.softDark,
                '--avt': hue.deep,
                '--avm': hue.mid,
                marginInlineStart: i === 0 ? 0 : -8,
                zIndex: shown.length - i,
              } as React.CSSProperties
            }
          >
            {(p.name || '?').trim().charAt(0).toUpperCase()}
            {p.online ? (
              <span
                aria-hidden
                className="absolute -bottom-px -end-px size-2 rounded-full border-2 border-background bg-success"
              />
            ) : null}
          </span>
        )
      })}
      {people.length > max && (
        <span className="ms-1.5 font-mono text-xs tabular-nums text-muted-foreground">
          +{people.length - max}
        </span>
      )}
    </div>
  )
}
