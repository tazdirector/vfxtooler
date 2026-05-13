import { prisma } from '@/lib/db'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ProjectNav } from '@/components/ProjectNav'
import { ProjectBudgetTicker } from '@/components/ProjectBudgetTicker'
import { ProjectShotsEditor } from '@/components/ProjectShotsEditor'

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const project = await prisma.project.findUnique({
    where: { id },
    select: { id: true, name: true, showType: true, totalShots: true },
  })
  if (!project) notFound()

  return (
    <div className="h-screen flex flex-col" style={{ backgroundColor: 'var(--color-background)' }}>
      {/* Top bar */}
      <header
        className="border-b px-6 py-3 flex items-center justify-between shrink-0"
        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
      >
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest">
          <Link href="/projects" className="hover:text-[#c4c6e4] transition-colors" style={{ color: 'var(--color-muted)' }}>
            VFX Breakdown
          </Link>
          <span style={{ color: 'var(--color-border)' }}>/</span>
          <span style={{ color: 'var(--color-foreground)' }}>{project.name}</span>
          <span
            className="border px-1.5 py-0.5 text-[9px]"
            style={{ borderColor: 'var(--color-border)', color: 'var(--color-muted)' }}
          >
            {project.showType}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <ProjectShotsEditor projectId={id} initialShots={project.totalShots} />
          <ProjectBudgetTicker projectId={id} />
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside
          className="w-52 border-r shrink-0 py-4"
          style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
        >
          <ProjectNav projectId={id} />
        </aside>

        {/* Main */}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
