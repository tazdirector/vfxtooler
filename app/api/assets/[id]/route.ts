import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const data: Record<string, unknown> = {}
  if (body.name !== undefined) data.name = body.name
  if (body.assetType !== undefined) data.assetType = body.assetType
  const asset = await prisma.vfxAsset.update({ where: { id }, data })
  return NextResponse.json(asset)
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await prisma.vfxAsset.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
