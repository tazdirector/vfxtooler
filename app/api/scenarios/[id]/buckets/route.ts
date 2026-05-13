import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const url = new URL(req.url)
  const episodeParam = url.searchParams.get('episode')
  const episodeNumber = episodeParam !== null ? parseInt(episodeParam, 10) : null

  const [allocations, scenario] = await Promise.all([
    prisma.bucketAllocation.findMany({ where: { scenarioId: id } }),
    prisma.budgetScenario.findUnique({ where: { id }, select: { projectId: true } }),
  ])

  if (!scenario) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const scriptFilter = episodeNumber !== null
    ? { projectId: scenario.projectId, episodeNumber }
    : { projectId: scenario.projectId }

  const vfxScenes = await prisma.scene.findMany({
    where: { isVfxScene: true, script: scriptFilter },
    select: { bucket: true },
  })

  const shotCounts: Record<string, number> = {}
  for (const s of vfxScenes) {
    const b = s.bucket ?? 'UNASSIGNED'
    shotCounts[b] = (shotCounts[b] ?? 0) + 1
  }

  return NextResponse.json({ allocations, shotCounts, totalVfxScenes: vfxScenes.length })
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json() as Array<{
    id: string
    bucket: string
    unitCost: number
    customUnitCost?: number | null
    region: string
    label?: string | null
    description?: string | null
  }>

  for (const alloc of body) {
    await prisma.bucketAllocation.update({
      where: { id: alloc.id },
      data: {
        unitCost: alloc.unitCost,
        customUnitCost: alloc.customUnitCost ?? null,
        region: alloc.region,
        label: alloc.label ?? null,
        description: alloc.description ?? null,
      },
    })
  }

  const updated = await prisma.bucketAllocation.findMany({ where: { scenarioId: id } })
  return NextResponse.json(updated)
}
