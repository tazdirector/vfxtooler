'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

interface Project {
  id: string
  name: string
  showType: string
  totalShots: number
  createdAt: string
  _count: { scripts: number; scenarios: number }
}

export default function ProjectsPage() {
  const router = useRouter()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [deletingProject, setDeletingProject] = useState<Project | null>(null)
  const [confirmName, setConfirmName] = useState('')
  const [deleting, setDeleting] = useState(false)
  const confirmInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/projects')
      .then((r) => r.json())
      .then((data) => { setProjects(data); setLoading(false) })
  }, [])

  function openDeleteModal(e: React.MouseEvent, project: Project) {
    e.stopPropagation()
    setDeletingProject(project)
    setConfirmName('')
    setTimeout(() => confirmInputRef.current?.focus(), 50)
  }

  function closeDeleteModal() {
    setDeletingProject(null)
    setConfirmName('')
  }

  async function handleDelete() {
    if (!deletingProject || confirmName !== deletingProject.name || deleting) return
    setDeleting(true)
    await fetch(`/api/projects/${deletingProject.id}`, { method: 'DELETE' })
    setProjects(prev => prev.filter(p => p.id !== deletingProject.id))
    setDeleting(false)
    setDeletingProject(null)
    setConfirmName('')
  }

  const canDelete = deletingProject !== null && confirmName === deletingProject.name

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--color-background)' }}>
      {/* Top bar */}
      <header
        className="border-b px-8 py-3 flex items-center justify-between"
        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
      >
        <div className="flex items-center gap-3">
          <span className="font-mono text-[13px] font-bold uppercase tracking-widest" style={{ color: 'var(--color-accent)' }}>
            VFX Breakdown
          </span>
          <span style={{ color: 'var(--color-border)' }}>/</span>
          <span className="font-mono text-[13px] uppercase tracking-widest" style={{ color: 'var(--color-muted)' }}>
            Projects
          </span>
        </div>
        <Link href="/projects/new">
          <Button variant="primary" size="sm">+ New Project</Button>
        </Link>
      </header>

      <main className="max-w-4xl mx-auto px-8 py-12">
        {/* Header */}
        <div className="mb-10">
          <p className="font-mono text-[11px] uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)' }}>
            // project index
          </p>
          <h1 className="font-mono text-[20px] font-bold uppercase tracking-wide" style={{ color: 'var(--color-foreground)' }}>
            Projects
          </h1>
        </div>

        {loading ? (
          <p className="font-mono text-[13px]" style={{ color: 'var(--color-muted)' }}>loading...</p>
        ) : projects.length === 0 ? (
          <div
            className="border border-dashed p-16 text-center"
            style={{ borderColor: 'var(--color-border)' }}
          >
            <p className="font-mono text-[13px] mb-6" style={{ color: 'var(--color-muted)' }}>
              // no projects found — create one to begin
            </p>
            <Link href="/projects/new">
              <Button variant="primary">+ New Project</Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-px">
            {/* Table header */}
            <div
              className="grid gap-4 px-4 py-3 border-b font-mono text-[11px] uppercase tracking-widest"
              style={{
                gridTemplateColumns: '1fr 80px 80px 120px 60px 40px',
                borderColor: 'var(--color-border)',
                color: 'var(--color-muted)',
              }}
            >
              <div>Project</div>
              <div>Type</div>
              <div className="text-right">Shots</div>
              <div>Scripts / Scenarios</div>
              <div className="text-right">Date</div>
              <div />
            </div>

            {projects.map((p) => (
              <div
                key={p.id}
                className="grid gap-4 px-4 py-3 border-b hover:bg-[#262738] transition-colors cursor-pointer group/row items-center"
                style={{
                  gridTemplateColumns: '1fr 80px 80px 120px 60px 40px',
                  borderColor: 'var(--color-border-muted)',
                }}
                onClick={() => router.push(`/projects/${p.id}`)}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="font-mono text-[13px] font-bold group-hover/row:text-[#5dd3d3] transition-colors truncate"
                    style={{ color: 'var(--color-foreground)' }}
                  >
                    {p.name}
                  </span>
                </div>

                <div className="flex items-center">
                  <Badge variant="default">{p.showType}</Badge>
                </div>

                <div className="flex items-center justify-end font-mono text-[13px]" style={{ color: 'var(--color-muted)' }}>
                  {p.totalShots.toLocaleString()}
                </div>

                <div className="flex items-center font-mono text-[13px]" style={{ color: 'var(--color-muted)' }}>
                  {p._count.scripts} / {p._count.scenarios}
                </div>

                <div className="flex items-center justify-end font-mono text-[11px]" style={{ color: 'var(--color-muted)' }}>
                  {new Date(p.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                </div>

                {/* Delete button — visible on hover */}
                <div className="flex items-center justify-end">
                  <button
                    className="opacity-0 group-hover/row:opacity-100 transition-opacity font-mono text-[11px] uppercase tracking-wider px-2 py-1 rounded border"
                    style={{
                      color: '#e05a5a',
                      borderColor: 'rgba(224,90,90,0.3)',
                      backgroundColor: 'rgba(224,90,90,0.06)',
                    }}
                    onClick={(e) => openDeleteModal(e, p)}
                    title="Delete project"
                  >
                    Del
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Delete confirmation modal */}
      {deletingProject && (
        <div
          className="fixed inset-0 flex items-center justify-center z-50"
          style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}
          onClick={closeDeleteModal}
        >
          <div
            className="w-full max-w-md p-6 rounded border"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
            }}
            onClick={e => e.stopPropagation()}
          >
            <p className="font-mono text-[11px] uppercase tracking-widest mb-4" style={{ color: '#e05a5a' }}>
              // delete project
            </p>
            <h2 className="font-mono text-[20px] font-bold uppercase tracking-wide mb-2" style={{ color: 'var(--color-foreground)' }}>
              {deletingProject.name}
            </h2>
            <p className="font-mono text-[14px] mb-6 leading-relaxed" style={{ color: 'var(--color-muted)' }}>
              This will permanently delete this project along with all scripts, scenes, scenarios, and crew data. This action cannot be undone.
            </p>

            <p className="font-mono text-[13px] mb-2" style={{ color: 'var(--color-muted)' }}>
              Type <span style={{ color: 'var(--color-foreground)' }}>{deletingProject.name}</span> to confirm:
            </p>
            <Input
              ref={confirmInputRef}
              className="mb-5 font-mono"
              placeholder={deletingProject.name}
              value={confirmName}
              onChange={e => setConfirmName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') handleDelete()
                if (e.key === 'Escape') closeDeleteModal()
              }}
            />

            <div className="flex gap-3 justify-end">
              <Button variant="ghost" size="sm" onClick={closeDeleteModal}>
                Cancel
              </Button>
              <button
                disabled={!canDelete || deleting}
                onClick={handleDelete}
                className="font-mono text-[14px] uppercase tracking-wider px-4 py-2 rounded border transition-all"
                style={{
                  color: canDelete ? '#fff' : 'rgba(224,90,90,0.4)',
                  borderColor: canDelete ? '#e05a5a' : 'rgba(224,90,90,0.2)',
                  backgroundColor: canDelete ? '#e05a5a' : 'transparent',
                  cursor: canDelete ? 'pointer' : 'not-allowed',
                }}
              >
                {deleting ? 'Deleting...' : 'Delete Project'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
