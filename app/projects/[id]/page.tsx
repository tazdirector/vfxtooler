import { prisma } from '@/lib/db'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ShotCountEditor } from '@/components/ShotCountEditor'
import { ProjectNameEditor } from '@/components/ProjectNameEditor'
import { EpisodeCountEditor } from '@/components/EpisodeCountEditor'
import { VfxDensityEditor } from '@/components/VfxDensityEditor'

export default async function ProjectOverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      scripts: { include: { _count: { select: { scenes: { where: { isVfxScene: true } } } } } },
      vfxAssets: true,
      scenarios: { orderBy: { createdAt: 'desc' } },
    },
  })
  if (!project) notFound()

  const vfxSceneCount = project.scripts.reduce((s, sc) => s + sc._count.scenes, 0)
  const isSeries = project.showType === 'Series' || project.showType === 'Mini-Series'

  const modules = [
    { href: `/projects/${id}/scripts`, label: 'Script Breakdown', cli: '01', desc: 'upload + parse screenplay pdfs', stat: `${project.scripts.length} scripts` },
    { href: `/projects/${id}/ballpark`, label: 'Ballpark Engine', cli: '02', desc: 'complexity mix + vendor rates', stat: `${project.scenarios.length} scenarios` },
    { href: `/projects/${id}/crew`, label: 'Crew & Overhead', cli: '03', desc: 'labor model + production calendar', stat: '' },
    { href: `/projects/${id}/dashboard`, label: 'Summary', cli: '04', desc: 'budget summary + pdf & csv export', stat: '' },
  ]

  return (
    <div className="p-8">
      <div className="mb-10">
        <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)' }}>
          // project overview
        </p>
        <ProjectNameEditor projectId={id} initialName={project.name} />
        <p className="font-mono text-xs" style={{ color: 'var(--color-muted)' }}>
          {project.showType.toLowerCase()} — {project.totalShots.toLocaleString()} estimated shots{isSeries ? ` — ${project.numEpisodes} episodes` : ''}
        </p>
      </div>

      {/* Stats */}
      <div
        className="gap-px mb-10 border border-[#383951]"
        style={{ display: 'grid', gridTemplateColumns: `repeat(${isSeries ? 6 : 5}, minmax(0, 1fr))` }}
      >
        {/* Total Shots — editable */}
        <div className="p-5" style={{ backgroundColor: 'var(--color-surface)' }}>
          <ShotCountEditor projectId={id} initialShots={project.totalShots} />
          <p className="font-mono text-[11px] uppercase tracking-widest" style={{ color: 'var(--color-muted)' }}>Total Shots</p>
        </div>
        {/* Episodes — series only */}
        {isSeries && (
          <div className="p-5" style={{ backgroundColor: 'var(--color-surface)', borderLeft: '1px solid var(--color-border)' }}>
            <EpisodeCountEditor projectId={id} initialCount={project.numEpisodes} />
            <p className="font-mono text-[11px] uppercase tracking-widest" style={{ color: 'var(--color-muted)' }}>Episodes</p>
          </div>
        )}
        {/* VFX Density — always visible */}
        <div className="p-5" style={{ backgroundColor: 'var(--color-surface)', borderLeft: '1px solid var(--color-border)' }}>
          <VfxDensityEditor projectId={id} initialPct={project.vfxDensityPct} />
          <p className="font-mono text-[11px] uppercase tracking-widest" style={{ color: 'var(--color-muted)' }}>VFX Density</p>
        </div>
        {[
          { label: 'VFX Scenes', value: vfxSceneCount },
          { label: 'Scripts', value: project.scripts.length },
          { label: 'Scenarios', value: project.scenarios.length },
        ].map((s) => (
          <div key={s.label} className="p-5" style={{ backgroundColor: 'var(--color-surface)', borderLeft: '1px solid var(--color-border)' }}>
            <p className="font-mono text-3xl font-bold mb-1" style={{ color: 'var(--color-accent)' }}>{s.value}</p>
            <p className="font-mono text-[11px] uppercase tracking-widest" style={{ color: 'var(--color-muted)' }}>{s.label}</p>
          </div>
        ))}
      </div>

      {/* Module grid */}
      <div className="grid grid-cols-2 gap-px border border-[#383951] mb-10">
        {modules.map((m, i) => (
          <Link key={m.href} href={m.href}>
            <div
              className="p-5 hover:bg-[#2e2f45] transition-colors cursor-pointer h-full group"
              style={{
                backgroundColor: 'var(--color-surface)',
                borderTop: i >= 2 ? '1px solid var(--color-border)' : undefined,
                borderLeft: i % 2 === 1 ? '1px solid var(--color-border)' : undefined,
              }}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[13px] font-bold" style={{ color: 'var(--color-border)' }}>{m.cli}</span>
                  <span className="font-mono text-[14px] font-bold uppercase tracking-wider group-hover:text-[#5dd3d3] transition-colors" style={{ color: 'var(--color-foreground)' }}>
                    {m.label}
                  </span>
                </div>
                {m.stat && (
                  <span className="font-mono text-[14px]" style={{ color: 'var(--color-muted)' }}>{m.stat}</span>
                )}
              </div>
              <p className="font-mono text-[14px]" style={{ color: 'var(--color-muted)' }}>
                // {m.desc}
              </p>
            </div>
          </Link>
        ))}
      </div>

      {/* Recent scenarios */}
      {project.scenarios.length > 0 && (
        <div>
          <p className="font-mono text-[13px] uppercase tracking-widest mb-3" style={{ color: 'var(--color-muted)' }}>
            // recent scenarios
          </p>
          <div className="border border-[#383951]" style={{ backgroundColor: 'var(--color-surface)' }}>
            {project.scenarios.slice(0, 5).map((s, i) => (
              <Link key={s.id} href={`/projects/${id}/ballpark?scenario=${s.id}`}>
                <div
                  className="flex items-center justify-between px-4 py-4 hover:bg-[#2e2f45] transition-colors cursor-pointer"
                  style={{ borderTop: i > 0 ? '1px solid var(--color-border-muted)' : undefined }}
                >
                  <span className="font-mono text-[14px]" style={{ color: 'var(--color-foreground)' }}>{s.name}</span>
                  <span className="font-mono text-[14px]" style={{ color: 'var(--color-muted)' }}>
                    {new Date(s.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
