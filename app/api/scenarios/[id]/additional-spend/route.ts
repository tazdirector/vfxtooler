import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const items = await prisma.additionalSpend.findMany({ where: { scenarioId: id } })
  return NextResponse.json(items)
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body: { label: string; amount: number }[] = await req.json()
  await prisma.additionalSpend.deleteMany({ where: { scenarioId: id } })
  const items = []
  for (const item of body) {
    items.push(await prisma.additionalSpend.create({
      data: { scenarioId: id, label: item.label, amount: item.amount },
    }))
  }
  return NextResponse.json(items)
}
