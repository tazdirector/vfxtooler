import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const scenes = await prisma.scene.findMany({
    where: { script: { projectId: id }, isVfxScene: true },
    select: { keywords: true },
  })
  const all = new Set<string>()
  for (const scene of scenes) {
    try {
      const kws: string[] = JSON.parse(scene.keywords || '[]')
      kws.forEach(k => { if (k.trim()) all.add(k.trim()) })
    } catch { /* skip malformed */ }
  }
  return NextResponse.json([...all].sort())
}
