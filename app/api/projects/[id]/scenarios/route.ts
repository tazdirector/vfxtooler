import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { DEFAULT_COST_PROFILES, BUCKETS } from '@/lib/constants'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const scenarios = await prisma.budgetScenario.findMany({
    where: { projectId: id },
    include: {
      bucketAllocations: true,
      crewRoster: true,
      productionCalendar: true,
      overheadConfig: true,
      taxIncentives: true,
      additionalSpends: true,
    },
    orderBy: { createdAt: 'desc' },
  })
  return NextResponse.json(scenarios)
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()

  const scenario = await prisma.budgetScenario.create({
    data: {
      projectId: id,
      name: body.name ?? 'New Scenario',
      type: body.type ?? 'ballpark',
      bucketAllocations: {
        create: BUCKETS.map((b) => ({
          bucket: b.id,
          unitCost: DEFAULT_COST_PROFILES.london[b.id],
          region: 'london',
        })),
      },
      overheadConfig: {
        create: { fringePct: 12, kitPct: 3, travelPct: 5, miscPct: 2 },
      },
      productionCalendar: {
        create: {},
      },
    },
    include: {
      bucketAllocations: true,
      overheadConfig: true,
      productionCalendar: true,
    },
  })

  return NextResponse.json(scenario, { status: 201 })
}
