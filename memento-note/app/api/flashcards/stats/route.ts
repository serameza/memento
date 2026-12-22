import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { isCardMastered } from '@/lib/flashcards/sm2'

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const userId = session.user.id
    const now = new Date()

    const oneYearAgo = new Date()
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1)

    // Reviews of the last year and all cards
    const [reviews, allCards] = await Promise.all([
      prisma.flashcardReview.findMany({
        where: {
          card: { deck: { userId } },
          reviewedAt: { gte: oneYearAgo },
        },
        select: { reviewedAt: true, grade: true },
        orderBy: { reviewedAt: 'asc' },
      }),
      prisma.flashcard.findMany({
        where: { deck: { userId } },
        select: {
          id: true,
          interval: true,
          easinessFactor: true,
          front: true,
          deck: { select: { id: true, name: true } },
        },
      }),
    ])

    // --- Heatmap (90 derniers jours) ---
    const heatmapMap = new Map<string, number>()
    for (const r of reviews) {
      const day = r.reviewedAt.toISOString().slice(0, 10)
      heatmapMap.set(day, (heatmapMap.get(day) || 0) + 1)
    }
    const heatmap = Array.from(heatmapMap.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-90)

    // --- Overall retention rate (mastered cards / total) ---
    const totalCards = allCards.length
    const masteredCount = allCards.filter((c) => isCardMastered(c.interval)).length
    const retentionRate = totalCards > 0 ? Math.round((masteredCount / totalCards) * 100) : 0

    // --- Weekly retention: actual success rate (grade >= 3) on real reviews ---
    const weekMs = 7 * 24 * 60 * 60 * 1000
    const retentionByWeek: { week: string; rate: number; total: number }[] = []

    for (let i = 7; i >= 0; i--) {
      const weekEnd = new Date(now.getTime() - i * weekMs)
      const weekStart = new Date(weekEnd.getTime() - weekMs)

      const weekReviews = reviews.filter((r) => {
        const t = r.reviewedAt.getTime()
        return t >= weekStart.getTime() && t < weekEnd.getTime()
      })

      const total = weekReviews.length
      const successful = weekReviews.filter((r) => r.grade >= 3).length
      // No review this week: null tells "no data" apart from "0%"
      const rate = total > 0 ? Math.round((successful / total) * 100) : -1

      retentionByWeek.push({
        week: weekStart.toISOString().slice(0, 10),
        rate,
        total,
      })
    }

    // --- Streak (consecutive days with at least one review) ---
    const reviewDays = new Set(reviews.map((r) => r.reviewedAt.toISOString().slice(0, 10)))
    let streak = 0
    for (let d = 0; d < 365; d++) {
      const day = new Date(now)
      day.setDate(day.getDate() - d)
      const key = day.toISOString().slice(0, 10)
      if (reviewDays.has(key)) {
        streak++
      } else {
        // Today may not have a review yet (start from yesterday)
        if (d === 0) continue
        break
      }
    }

    // --- Hardest cards (lowest ease factor) ---
    const difficultCards = [...allCards]
      .sort((a, b) => a.easinessFactor - b.easinessFactor)
      .slice(0, 10)
      .map((c) => ({
        id: c.id,
        front: c.front.slice(0, 200),
        easinessFactor: c.easinessFactor,
        deckId: c.deck.id,
        deckName: c.deck.name,
      }))

    return NextResponse.json({
      heatmap,
      retentionRate,
      retentionByWeek,
      difficultCards,
      totalReviews: reviews.length,
      streak,
      totalCards,
      masteredCount,
    })
  } catch (error) {
    console.error('[flashcards/stats]', error)
    return NextResponse.json({ error: 'Failed to load stats' }, { status: 500 })
  }
}
