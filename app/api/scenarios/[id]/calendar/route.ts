import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const calendar = await prisma.productionCalendar.findUnique({ where: { scenarioId: id } })
  return NextResponse.json(calendar ?? { prepWeeks: 0, shootWeeks: 0, postWeeks: 0 })
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()

  const calendar = await prisma.productionCalendar.upsert({
    where: { scenarioId: id },
    update: {
      prepWeeks: body.prepWeeks ?? 0,
      shootWeeks: body.shootWeeks ?? 0,
      postWeeks: body.postWeeks ?? 0,
    },
    create: {
      scenarioId: id,
      prepWeeks: body.prepWeeks ?? 0,
      shootWeeks: body.shootWeeks ?? 0,
      postWeeks: body.postWeeks ?? 0,
    },
  })
  return NextResponse.json(calendar)
}
