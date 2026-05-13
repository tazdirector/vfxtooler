'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { SHOW_TYPES } from '@/lib/constants'

export default function NewProjectPage() {
  const router = useRouter()
  const [form, setForm] = useState({ name: '', showType: 'Film', totalShots: 0, numEpisodes: 8, vfxDensityPct: 50 })
  const isSeries = form.showType === 'Series' || form.showType === 'Mini-Series'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { setError('project name is required'); return }
    setLoading(true)
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const project = await res.json()
    router.push(`/projects/${project.id}`)
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--color-background)' }}>
      <header
        className="border-b px-8 py-3 flex items-center gap-2"
        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
      >
        <Link href="/projects" className="font-mono text-[11px] uppercase tracking-widest hover:text-[#c4c6e4] transition-colors" style={{ color: 'var(--color-muted)' }}>
          VFX Breakdown
        </Link>
        <span style={{ color: 'var(--color-border)' }}>/</span>
        <Link href="/projects" className="font-mono text-[11px] uppercase tracking-widest hover:text-[#c4c6e4] transition-colors" style={{ color: 'var(--color-muted)' }}>
          Projects
        </Link>
        <span style={{ color: 'var(--color-border)' }}>/</span>
        <span className="font-mono text-[11px] uppercase tracking-widest" style={{ color: 'var(--color-foreground)' }}>New</span>
      </header>

      <main className="flex-1 flex items-start justify-center pt-20 px-8">
        <div className="w-full max-w-md">
          <p className="font-mono text-[10px] uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)' }}>
            // new project
          </p>
          <h1 className="font-mono text-xl font-bold uppercase tracking-wide mb-8" style={{ color: 'var(--color-foreground)' }}>
            Create Project
          </h1>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)' }}>
                --name =
              </label>
              <Input
                placeholder="e.g. THE TITAN — Season 2"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)' }}>
                --type =
              </label>
              <Select value={form.showType} onChange={(e) => setForm({ ...form, showType: e.target.value })}>
                {SHOW_TYPES.map((t) => <option key={t}>{t}</option>)}
              </Select>
            </div>

            {isSeries && (
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)' }}>
                  --episodes =
                </label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  placeholder="8"
                  value={form.numEpisodes || ''}
                  onChange={(e) => setForm({ ...form, numEpisodes: parseInt(e.target.value) || 1 })}
                />
                <p className="font-mono text-[10px] mt-1.5" style={{ color: 'var(--color-muted)' }}>
                  // number of episodes in the series
                </p>
              </div>
            )}

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)' }}>
                --shots =
              </label>
              <Input
                type="number"
                min={0}
                placeholder="450"
                value={form.totalShots || ''}
                onChange={(e) => setForm({ ...form, totalShots: parseInt(e.target.value) || 0 })}
              />
              <p className="font-mono text-[10px] mt-1.5" style={{ color: 'var(--color-muted)' }}>
                // estimated total — can be updated later
              </p>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)' }}>
                --vfx-density =
              </label>
              <Input
                type="number"
                min={0}
                max={100}
                placeholder="50"
                value={form.vfxDensityPct || ''}
                onChange={(e) => setForm({ ...form, vfxDensityPct: parseFloat(e.target.value) || 50 })}
              />
              <p className="font-mono text-[10px] mt-1.5" style={{ color: 'var(--color-muted)' }}>
                // % of editorial cuts that are VFX shots (0–100)
              </p>
            </div>

            {error && (
              <p className="font-mono text-[11px]" style={{ color: 'var(--color-danger)' }}>
                error: {error}
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <Button type="submit" variant="primary" size="md" disabled={loading}>
                {loading ? 'Creating...' : '$ Create Project'}
              </Button>
              <Link href="/projects">
                <Button type="button" variant="secondary" size="md">Cancel</Button>
              </Link>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}
