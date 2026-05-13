import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      scripts: { include: { scenes: { select: { id: true, isVfxScene: true } } } },
      vfxAssets: true,
      scenarios: { orderBy: { createdAt: 'desc' } },
    },
  })
  if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(project)
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body.name !== undefined) data.name = body.name
  if (body.showType !== undefined) data.showType = body.showType
  if (body.totalShots !== undefined) data.totalShots = body.totalShots
  if (body.numEpisodes !== undefined) data.numEpisodes = body.numEpisodes
  if (body.vfxDensityPct !== undefined) data.vfxDensityPct = body.vfxDensityPct
  const project = await prisma.project.update({ where: { id }, data })
  return NextResponse.json(project)
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await prisma.project.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
