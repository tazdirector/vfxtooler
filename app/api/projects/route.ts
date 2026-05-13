import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET() {
  const projects = await prisma.project.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      _count: { select: { scripts: true, scenarios: true } },
    },
  })
  return NextResponse.json(projects)
}

export async function POST(req: Request) {
  const body = await req.json()
  const project = await prisma.project.create({
    data: {
      name: body.name,
      showType: body.showType ?? 'Film',
      totalShots: body.totalShots ?? 0,
      numEpisodes: body.numEpisodes ?? 1,
      vfxDensityPct: body.vfxDensityPct ?? 50,
    },
  })
  return NextResponse.json(project, { status: 201 })
}
