import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { writeFile, mkdir } from 'fs/promises'
import path from 'path'
import { put } from '@vercel/blob'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const scripts = await prisma.script.findMany({
    where: { projectId: id },
    include: {
      scenes: {
        orderBy: { sceneNumber: 'asc' },
      },
    },
    orderBy: { createdAt: 'desc' },
  })
  return NextResponse.json(scripts)
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const formData = await req.formData()
  const file = formData.get('file') as File

  if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 })
  if (!file.name.endsWith('.pdf')) return NextResponse.json({ error: 'Only PDF files are supported' }, { status: 400 })

  const filename = `${id}-${Date.now()}-${file.name.replace(/[^a-z0-9.\-_]/gi, '_')}`
  let storagePath: string

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(filename, file, { access: 'public' })
    storagePath = blob.url
  } else {
    const uploadDir = path.join(process.cwd(), 'public', 'uploads')
    await mkdir(uploadDir, { recursive: true })
    const buffer = Buffer.from(await file.arrayBuffer())
    await writeFile(path.join(uploadDir, filename), buffer)
    storagePath = path.join(uploadDir, filename)
  }

  const episodeRaw = formData.get('episodeNumber')
  const episodeNumber = episodeRaw ? parseInt(episodeRaw as string, 10) : null

  const script = await prisma.script.create({
    data: {
      projectId: id,
      filename: file.name,
      storagePath,
      episodeNumber: episodeNumber ?? null,
    },
  })

  return NextResponse.json(script, { status: 201 })
}
