import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const incentives = await prisma.taxIncentive.findMany({ where: { scenarioId: id } })
  return NextResponse.json(incentives)
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json() as Array<{ region: string; ratePct: number }>

  await prisma.taxIncentive.deleteMany({ where: { scenarioId: id } })
  if (body.length > 0) {
    await prisma.taxIncentive.createMany({
      data: body.map((t) => ({ scenarioId: id, region: t.region, ratePct: t.ratePct })),
    })
  }

  const incentives = await prisma.taxIncentive.findMany({ where: { scenarioId: id } })
  return NextResponse.json(incentives)
}
