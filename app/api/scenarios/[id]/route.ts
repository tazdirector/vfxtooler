import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const scenario = await prisma.budgetScenario.findUnique({
    where: { id },
    include: {
      bucketAllocations: true,
      crewRoster: true,
      productionCalendar: true,
      overheadConfig: true,
      taxIncentives: true,
      additionalSpends: true,
      project: { select: { totalShots: true, name: true, showType: true, numEpisodes: true } },
    },
  })
  if (!scenario) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(scenario)
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body.name !== undefined) data.name = body.name
  if (body.assetPct !== undefined) data.assetPct = body.assetPct
  const scenario = await prisma.budgetScenario.update({
    where: { id },
    data,
  })
  return NextResponse.json(scenario)
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await prisma.budgetScenario.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
