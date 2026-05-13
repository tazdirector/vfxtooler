import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const assets = await prisma.vfxAsset.findMany({ where: { projectId: id } })
  return NextResponse.json(assets)
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const asset = await prisma.vfxAsset.create({
    data: { projectId: id, name: body.name, assetType: body.assetType ?? 'OTHER' },
  })
  return NextResponse.json(asset)
}
