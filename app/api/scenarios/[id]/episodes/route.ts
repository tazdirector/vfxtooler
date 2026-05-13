import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body: Array<{ episode: number; shotsOverride?: number | null; adjustPct?: number }> = await req.json()

  await Promise.all(
    body.map(item =>
      prisma.episodeConfig.upsert({
        where: { scenarioId_episode: { scenarioId: id, episode: item.episode } },
        update: {
          ...(item.shotsOverride !== undefined && { shotsOverride: item.shotsOverride }),
          ...(item.adjustPct !== undefined && { adjustPct: item.adjustPct }),
        },
        create: {
          scenarioId: id,
          episode: item.episode,
          shotsOverride: item.shotsOverride ?? null,
          adjustPct: item.adjustPct ?? 0,
        },
      })
    )
  )

  const configs = await prisma.episodeConfig.findMany({ where: { scenarioId: id } })
  return NextResponse.json(configs)
}
