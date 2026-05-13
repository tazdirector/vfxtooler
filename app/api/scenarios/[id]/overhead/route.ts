import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const config = await prisma.overheadConfig.findUnique({ where: { scenarioId: id } })
  return NextResponse.json(config)
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()

  const config = await prisma.overheadConfig.upsert({
    where: { scenarioId: id },
    update: {
      fringePct: body.fringePct,
      kitPct: body.kitPct,
      travelPct: body.travelPct,
      miscPct: body.miscPct,
    },
    create: {
      scenarioId: id,
      fringePct: body.fringePct ?? 12,
      kitPct: body.kitPct ?? 3,
      travelPct: body.travelPct ?? 5,
      miscPct: body.miscPct ?? 2,
    },
  })
  return NextResponse.json(config)
}
