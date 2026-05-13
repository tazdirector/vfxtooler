import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const scenario = await prisma.budgetScenario.findUnique({
    where: { id },
    include: {
      bucketAllocations: true,
      episodeConfigs: true,
      project: { select: { totalShots: true, numEpisodes: true } },
    },
  })
  if (!scenario) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { totalShots, numEpisodes } = scenario.project
  const baseEpisodeShots = numEpisodes > 0 ? Math.floor(totalShots / numEpisodes) : 0
  const { projectId } = scenario

  // Find which episodes have at least one parsed script
  const parsedScripts = await prisma.script.findMany({
    where: { projectId, episodeNumber: { not: null }, parsedAt: { not: null } },
    select: { episodeNumber: true },
  })
  const scriptedEpisodes = new Set(parsedScripts.map(s => s.episodeNumber!))

  // Fetch scene counts per scripted episode in parallel
  const episodeNums = Array.from({ length: numEpisodes }, (_, i) => i + 1)
  const sceneCountsByEp = await Promise.all(
    episodeNums.map(async (ep) => {
      if (!scriptedEpisodes.has(ep)) return { ep, shotCounts: {} as Record<string, number>, totalVfxScenes: 0 }
      const scenes = await prisma.scene.findMany({
        where: { isVfxScene: true, script: { projectId, episodeNumber: ep, parsedAt: { not: null } } },
        select: { bucket: true },
      })
      const shotCounts: Record<string, number> = {}
      for (const s of scenes) {
        const b = s.bucket ?? 'UNASSIGNED'
        shotCounts[b] = (shotCounts[b] ?? 0) + 1
      }
      return { ep, shotCounts, totalVfxScenes: scenes.length }
    })
  )

  // Average distribution from scripted episodes (for estimated ep fallback)
  const scriptedData = sceneCountsByEp.filter(e => e.totalVfxScenes > 0)
  const avgShotCounts: Record<string, number> = {}
  let avgTotalVfxScenes = 0
  if (scriptedData.length > 0) {
    const allBuckets = new Set(scriptedData.flatMap(e => Object.keys(e.shotCounts)))
    for (const bucket of allBuckets) {
      avgShotCounts[bucket] = scriptedData.reduce((s, e) => s + (e.shotCounts[bucket] ?? 0), 0) / scriptedData.length
    }
    avgTotalVfxScenes = scriptedData.reduce((s, e) => s + e.totalVfxScenes, 0) / scriptedData.length
  }

  const configByEp = Object.fromEntries(scenario.episodeConfigs.map(c => [c.episode, c]))

  const episodes = episodeNums.map((ep) => {
    const epData = sceneCountsByEp.find(e => e.ep === ep)!
    const hasScript = scriptedEpisodes.has(ep) && epData.totalVfxScenes > 0
    const config = configByEp[ep]
    const shotsOverride = config?.shotsOverride ?? null
    const adjustPct = config?.adjustPct ?? 0
    const baseShots = shotsOverride ?? baseEpisodeShots
    const effectiveShots = hasScript
      ? baseShots
      : Math.round(baseShots * (1 + adjustPct / 100))

    return {
      episode: ep,
      hasScript,
      shotsOverride,
      adjustPct,
      shotCounts: hasScript ? epData.shotCounts : avgShotCounts,
      totalVfxScenes: hasScript ? epData.totalVfxScenes : avgTotalVfxScenes,
      effectiveShots,
      isEstimated: !hasScript,
    }
  })

  return NextResponse.json({
    numEpisodes,
    totalShots,
    baseEpisodeShots,
    allocations: scenario.bucketAllocations,
    episodes,
  })
}
