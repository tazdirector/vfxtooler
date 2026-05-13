import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const crew = await prisma.crewRoster.findMany({ where: { scenarioId: id } })
  return NextResponse.json(crew)
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json() as Array<{ role: string; ratePerWeek: number; phase: string; weeks: number }>

  await prisma.crewRoster.deleteMany({ where: { scenarioId: id } })
  await prisma.crewRoster.createMany({
    data: body.map((c) => ({ scenarioId: id, ...c })),
  })

  const crew = await prisma.crewRoster.findMany({ where: { scenarioId: id } })
  return NextResponse.json(crew)
}
