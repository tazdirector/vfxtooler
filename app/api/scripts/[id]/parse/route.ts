import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { parseScriptPdf } from '@/lib/claude'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const script = await prisma.script.findUnique({ where: { id } })
  if (!script) return NextResponse.json({ error: 'Script not found' }, { status: 404 })

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: 'ANTHROPIC_API_KEY is not configured' }, { status: 500 })
  }

  try {
    const result = await parseScriptPdf(script.storagePath)

    // Delete existing scenes for a re-parse
    await prisma.scene.deleteMany({ where: { scriptId: id } })
    await prisma.vfxAsset.deleteMany({ where: { projectId: script.projectId } })

    // Insert scenes
    for (const scene of result.scenes) {
      const created = await prisma.scene.create({
        data: {
          scriptId: id,
          sceneNumber: scene.sceneNumber,
          intExt: scene.intExt,
          location: scene.location,
          timeOfDay: scene.timeOfDay,
          description: scene.description,
          vfxSummary: scene.vfxSummary,
          isVfxScene: scene.isVfxScene,
          keywords: JSON.stringify(scene.keywords),
          pageCount: scene.pageCount ?? 1.0,
        },
      })

      // Create a shot for each VFX scene with a default bucket
      if (scene.isVfxScene) {
        await prisma.shot.create({
          data: {
            sceneId: created.id,
            projectId: script.projectId,
            bucket: 'MEDIUM',
            description: scene.vfxSummary ?? '',
          },
        })
      }
    }

    // Insert assets
    for (const asset of result.assets) {
      await prisma.vfxAsset.create({
        data: {
          projectId: script.projectId,
          name: asset.name,
          assetType: asset.assetType,
          estimatedBuildCost: 0,
        },
      })
    }

    await prisma.script.update({
      where: { id },
      data: { parsedAt: new Date() },
    })

    const scenes = await prisma.scene.findMany({ where: { scriptId: id } })
    return NextResponse.json({ ok: true, sceneCount: scenes.length, assetCount: result.assets.length })
  } catch (err) {
    console.error('Parse error:', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
