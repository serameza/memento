'use client'

import React, { useState } from 'react'
import type { BrainstormActivityItem } from '@/types/brainstorm'

type T = (key: string, params?: Record<string, string | number>) => string

const EXTRA_ACTION_KEYS: Record<string, string> = {
  idea_converted: 'appViews.brainstorm.activityIdeaConverted',
  session_finalized: 'appViews.brainstorm.activitySessionFinalized',
}

function actionLabel(action: string, t: T): string {
  const extra = EXTRA_ACTION_KEYS[action]
  if (extra) return t(extra)
  const key = `brainstorm.activity.${action}`
  const translated = t(key)
  return translated && translated !== key ? translated : action
}

function when(dateStr: string, t: T, language: string): string {
  const date = new Date(dateStr)
  const mins = Math.floor((Date.now() - date.getTime()) / 60000)
  if (mins < 1) return t('brainstorm.justNow')
  if (mins < 60)
    return new Intl.RelativeTimeFormat(language, { style: 'short', numeric: 'always' }).format(
      -mins,
      'minute',
    )
  if (mins < 60 * 24)
    return date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })
  return date.toLocaleDateString(language, { day: 'numeric', month: 'short' })
}

/** Session activity as plain lines: who, what, when. */
export function ActivityFeed({
  activities,
  t,
  language,
  limit = 5,
}: {
  activities: BrainstormActivityItem[]
  t: T
  language: string
  limit?: number
}) {
  const [expanded, setExpanded] = useState(false)
  if (activities.length === 0) {
    return (
      <p className="border-t border-border py-2.5 text-[13px] text-muted-foreground">
        {t('brainstorm.noActivity')}
      </p>
    )
  }
  const shown = expanded ? activities : activities.slice(0, limit)
  return (
    <>
      <ul className="border-b border-border">
        {shown.map((item) => {
          const title: string | undefined = item.details?.ideaTitle
          return (
            <li
              key={item.id}
              className="border-t border-border py-2.5 text-[13px] leading-[1.5] text-foreground"
            >
              <span className="font-medium">{item.user?.name || t('brainstorm.aiIdea')}</span>{' '}
              {actionLabel(item.action, t)}{' '}
              {title ? (
                <span dir="auto" className="font-serif text-[14px] italic text-muted-foreground">
                  {title.length > 34 ? title.slice(0, 33).trimEnd() + '…' : title}
                </span>
              ) : null}{' '}
              <span className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                · {when(item.createdAt, t, language)}
              </span>
            </li>
          )
        })}
      </ul>
      {activities.length > limit && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-2 self-start rounded-md text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {expanded
            ? t('appViews.brainstorm.showLess')
            : t('appViews.brainstorm.showAll', { count: activities.length })}
        </button>
      )}
    </>
  )
}
