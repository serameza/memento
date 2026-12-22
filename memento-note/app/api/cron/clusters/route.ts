import { hasPersistedAiConsent } from '@/lib/consent/server-consent'
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { clusteringService } from '@/lib/ai/services/clustering.service'
import { bridgeNotesService } from '@/lib/ai/services/bridge-notes.service'
import { isAuthorizedCronRequest } from '@/lib/cron-auth'

/**
 * Cron endpoint for automatic cluster recalculation.
 *
 * This endpoint is designed to be called by a cron job or scheduler.
 * It processes users who need cluster updates based on:
 * 1. Data change percentage (> 5%)
 * 2. Time since last calculation (> 24 hours)
 *
 * GET /api/cron/clusters (Authorization: Bearer CRON_SECRET)
 *
 * The secret parameter must match the environment variable CRON_SECRET.
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET
    if (!cronSecret) {
      return NextResponse.json({ error: 'Cron not configured' }, { status: 503 })
    }

    if (!isAuthorizedCronRequest(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Find users who need recalculation
    // Users who either:
    // 1. Have no clusters calculated yet
    // 2. Have data changes > 5% since last calculation
    // 3. Haven't had calculations in > 24 hours

    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)

    // Too few indexed notes never make a theme: these accounts filled every run for nothing.
    const accountsWithEnoughNotes = await prisma.note.groupBy({
      by: ['userId'],
      where: { trashedAt: null, noteEmbedding: { isNot: null } },
      having: { userId: { _count: { gte: clusteringService.MIN_NOTES_FOR_CLUSTERING } } },
    })

    const usersToProcess = await prisma.user.findMany({
      where: {
        id: { in: accountsWithEnoughNotes.flatMap((row) => row.userId ?? []) },
        // Clustering embeds note text with the AI provider: only users with AI consent.
        aiSettings: { is: { aiProcessingConsent: true } },
        OR: [
          // Users who never had clusters calculated
          {
            noteClusters: {
              none: {},
            },
          },
          // Users with stale cluster data
          {
            noteClusters: {
              some: {
                lastCalculated: {
                  lt: oneDayAgo,
                },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        email: true,
      },
      take: 50, // Process up to 50 users per run
    })

    const results = {
      processed: 0,
      skipped: 0,
      errors: 0,
      details: [] as Array<{ userId: string; clusters: number; bridges: number; error?: string }>,
    }

    for (const user of usersToProcess) {
      try {
        // Check if recalculation is needed based on data change
        const shouldRecalc = await clusteringService.shouldRecalculate(user.id)

        if (!shouldRecalc) {
          results.skipped++
          continue
        }

        // Perform clustering
        const clusterResults = await clusteringService.clusterNotes(user.id)

        // No group of close notes: a normal result, not an error.
        if (clusterResults.clusters.length === 0) {
          results.skipped++
          continue
        }

        // Name from in-memory members (before save — generateClusterName needs DB rows)
        await clusteringService.nameClustersFromResults(user.id, clusterResults, { useAi: false }) // background: free heuristic names

        // Save results
        await clusteringService.saveClusteringResults(user.id, clusterResults)

        // Detect and save bridge notes
        const bridgeNotes = await bridgeNotesService.detectBridgeNotes(user.id)
        await bridgeNotesService.saveBridgeNotes(user.id, bridgeNotes)

        results.processed++
        results.details.push({
          userId: user.id,
          clusters: clusterResults.clusters.length,
          bridges: bridgeNotes.length,
        })
      } catch (error) {
        console.error(`Error processing user ${user.id}:`, error)
        results.errors++
        results.details.push({
          userId: user.id,
          clusters: 0,
          bridges: 0,
          error: error instanceof Error ? error.message : 'Unknown error',
        })
      }
    }

    return NextResponse.json({
      success: true,
      ...results,
      message: `Processed ${results.processed} users, skipped ${results.skipped}, ${results.errors} errors`,
    })
  } catch (error) {
    console.error('Error in cluster cron job:', error)
    return NextResponse.json(
      {
        error: 'Cron job failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    )
  }
}

/**
 * POST /api/cron/clusters
 * Manual trigger for cluster recalculation (admin only).
 * Requires admin authentication.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if user is admin
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    })

    if (user?.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json()
    const { userId, forceAll } = body

    if (userId) {
      if (!(await hasPersistedAiConsent(userId))) {
        return NextResponse.json(
          { success: false, userId, error: 'AI consent required' },
          { status: 409 },
        )
      }
      // Process specific user
      const clusterResults = await clusteringService.clusterNotes(userId)
      await clusteringService.nameClustersFromResults(userId, clusterResults, { useAi: false }) // background: free heuristic names
      await clusteringService.saveClusteringResults(userId, clusterResults)
      const bridgeNotes = await bridgeNotesService.detectBridgeNotes(userId)
      await bridgeNotesService.saveBridgeNotes(userId, bridgeNotes)

      return NextResponse.json({
        success: true,
        userId,
        clusters: clusterResults.clusters.length,
        bridges: bridgeNotes.length,
      })
    }

    if (forceAll) {
      // Process all users (use with caution)
      const users = await prisma.user.findMany({
        select: { id: true },
        take: 100, // Limit to 100 users per request
      })

      const results = {
        processed: 0,
        errors: 0,
      }

      for (const user of users) {
        try {
          if (!(await hasPersistedAiConsent(user.id))) continue
          const clusterResults = await clusteringService.clusterNotes(user.id)
          await clusteringService.nameClustersFromResults(user.id, clusterResults, { useAi: false }) // background: free heuristic names
          await clusteringService.saveClusteringResults(user.id, clusterResults)
          const bridgeNotes = await bridgeNotesService.detectBridgeNotes(user.id)
          await bridgeNotesService.saveBridgeNotes(user.id, bridgeNotes)

          results.processed++
        } catch {
          results.errors++
        }
      }

      return NextResponse.json({
        success: true,
        ...results,
      })
    }

    return NextResponse.json({ error: 'Must provide userId or forceAll=true' }, { status: 400 })
  } catch (error) {
    console.error('Error in manual cluster trigger:', error)
    return NextResponse.json({ error: 'Failed to trigger recalculation' }, { status: 500 })
  }
}
