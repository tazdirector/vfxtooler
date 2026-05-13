import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const body = await req.json()

  const data: { isVfxScene?: boolean; bucket?: string | null; keywords?: string; pageCount?: number } = {}
  if (body.isVfxScene !== undefined) data.isVfxScene = body.isVfxScene
  if (body.bucket !== undefined) data.bucket = body.bucket
  if (body.keywords !== undefined) data.keywords = body.keywords
  if (body.pageCount !== undefined) data.pageCount = body.pageCount

  const scene = await prisma.scene.update({ where: { id }, data })
  return NextResponse.json(scene)
}
