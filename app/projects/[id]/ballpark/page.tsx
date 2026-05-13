'use client'
import { use, useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { BUCKETS, REGIONS, DEFAULT_COST_PROFILES, type BucketId } from '@/lib/constants'
import { formatCurrency } from '@/lib/utils'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'

interface Allocation {
  id: string
  bucket: BucketId
  unitCost: number
  customUnitCost: number | null
  region: string
  label: string | null
  description: string | null
}

interface Scenario {
  id: string
  name: string
  assetPct: number
  bucketAllocations: Allocation[]
}

interface EpisodeData {
  episode: number
  hasScript: boolean
  shotsOverride: number | null
  adjustPct: number
  shotCounts: Record<string, number>
  totalVfxScenes: number
  effectiveShots: number
  isEstimated: boolean
}

interface SeriesData {
  numEpisodes: number
  totalShots: number
  baseEpisodeShots: number
  allocations: Allocation[]
  episodes: EpisodeData[]
}

type SaveStatus = 'idle' | 'saving' | 'saved'

function calcEpSpend(ep: EpisodeData, allocations: Allocation[]): number {
  const totalVfx = Object.values(ep.shotCounts).reduce((s, n) => s + n, 0)
  if (totalVfx === 0) return 0
  return allocations.reduce((sum, a) => {
    const pct = (ep.shotCounts[a.bucket] ?? 0) / totalVfx
    return sum + Math.round(pct * ep.effectiveShots) * a.unitCost
  }, 0)
}

export default function BallparkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [project, setProject] = useState<{ totalShots: number; name: string; showType: string; numEpisodes: number } | null>(null)
  const [scenarios, setScenarios] = useState<Scenario[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [allocations, setAllocations] = useState<Allocation[]>([])
  const [shotCounts, setShotCounts] = useState<Record<string, number>>({})
  const [totalVfxScenes, setTotalVfxScenes] = useState(0)
  const [region, setRegion] = useState('london')
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [assetPct, setAssetPct] = useState(15)

  // Series state
  const [isSeries, setIsSeries] = useState(false)
  const [numEpisodes, setNumEpisodes] = useState(1)
  const [activeEpisode, setActiveEpisode] = useState(1)
  const [seriesData, setSeriesData] = useState<SeriesData | null>(null)

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingAllocations = useRef<Allocation[]>([])
  const activeIdRef = useRef<string | null>(null)
  const assetPctTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingAssetPct = useRef<number | null>(null)
  const pendingEpisodeUpdates = useRef<Record<number, { shotsOverride?: number | null; adjustPct?: number }>>({})
  const episodeSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const loadProject = useCallback(async () => {
    const p = await fetch(`/api/projects/${id}`).then(r => r.json())
    setProject(p)
    const series = p.showType === 'Series' || p.showType === 'Mini-Series'
    setIsSeries(series)
    setNumEpisodes(p.numEpisodes ?? 1)
    return p
  }, [id])

  const loadScenarios = useCallback(async () => {
    const res = await fetch(`/api/projects/${id}/scenarios`)
    if (!res.ok) { setLoading(false); return [] }
    const data: Scenario[] = await res.json()
    setScenarios(data)
    setLoading(false)
    return data
  }, [id])

  async function loadBuckets(scenarioId: string) {
    const res = await fetch(`/api/scenarios/${scenarioId}/buckets`)
    if (!res.ok) return
    const data = await res.json()
    setAllocations(data.allocations ?? [])
    setShotCounts(data.shotCounts ?? {})
    setTotalVfxScenes(data.totalVfxScenes ?? 0)
    if ((data.allocations ?? []).length > 0) setRegion(data.allocations[0].region)
  }

  async function loadSeriesData(scenarioId: string) {
    const res = await fetch(`/api/scenarios/${scenarioId}/series`)
    if (!res.ok) return
    const data: SeriesData = await res.json()
    setSeriesData(data)
    setAllocations(data.allocations ?? [])
    if ((data.allocations ?? []).length > 0) setRegion(data.allocations[0].region)
  }

  useEffect(() => {
    Promise.all([loadProject(), loadScenarios()]).then(([projectData, scenariosData]) => {
      if (scenariosData.length > 0) {
        const s0 = scenariosData[0]
        activeIdRef.current = s0.id
        setActiveId(s0.id)
        setAssetPct(s0.assetPct ?? 15)
        const series = projectData.showType === 'Series' || projectData.showType === 'Mini-Series'
        if (series) {
          loadSeriesData(s0.id)
        } else {
          loadBuckets(s0.id)
        }
      }
    })
  }, [loadProject, loadScenarios])

  useEffect(() => {
    function handler(e: Event) {
      const { projectId: pid, totalShots } = (e as CustomEvent<{ projectId: string; totalShots: number }>).detail
      if (pid !== id) return
      setProject(prev => prev ? { ...prev, totalShots } : prev)
    }
    window.addEventListener('vfx:shotsUpdated', handler)
    return () => window.removeEventListener('vfx:shotsUpdated', handler)
  }, [id])

  async function flushPendingSave() {
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null }
    if (activeIdRef.current && pendingAllocations.current.length > 0) {
      await fetch(`/api/scenarios/${activeIdRef.current}/buckets`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pendingAllocations.current),
      })
      pendingAllocations.current = []
      setSaveStatus('idle')
    }
    if (assetPctTimer.current) { clearTimeout(assetPctTimer.current); assetPctTimer.current = null }
    if (activeIdRef.current && pendingAssetPct.current !== null) {
      await fetch(`/api/scenarios/${activeIdRef.current}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetPct: pendingAssetPct.current }),
      })
      pendingAssetPct.current = null
    }
    if (episodeSaveTimer.current) { clearTimeout(episodeSaveTimer.current); episodeSaveTimer.current = null }
    if (activeIdRef.current && Object.keys(pendingEpisodeUpdates.current).length > 0) {
      const body = Object.entries(pendingEpisodeUpdates.current).map(([ep, patch]) => ({ episode: parseInt(ep), ...patch }))
      await fetch(`/api/scenarios/${activeIdRef.current}/episodes`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      pendingEpisodeUpdates.current = {}
    }
  }

  async function selectScenario(s: Scenario) {
    await flushPendingSave()
    activeIdRef.current = s.id
    setActiveId(s.id)
    setAssetPct(s.assetPct ?? 15)
    setActiveEpisode(1)
    setSeriesData(null)
    if (isSeries) {
      loadSeriesData(s.id)
    } else {
      loadBuckets(s.id)
    }
  }

  function scheduleAutoSave(allocs: Allocation[]) {
    pendingAllocations.current = allocs
    setSaveStatus('idle')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      if (!activeIdRef.current) return
      setSaveStatus('saving')
      await fetch(`/api/scenarios/${activeIdRef.current}/buckets`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pendingAllocations.current),
      })
      pendingAllocations.current = []
      setSaveStatus('saved')
      setTimeout(() => setSaveStatus('idle'), 1500)
    }, 600)
  }

  function updateField(bucket: BucketId, field: keyof Allocation, value: string | number | null) {
    const next = allocations.map(a => {
      if (field === 'unitCost') {
        return a.bucket === bucket
          ? { ...a, unitCost: value as number, customUnitCost: value as number, region: 'custom' }
          : { ...a, region: 'custom' }
      }
      return a.bucket === bucket ? { ...a, [field]: value } : a
    })
    setAllocations(next)
    if (isSeries && seriesData) setSeriesData({ ...seriesData, allocations: next })
    scheduleAutoSave(next)
    if (field === 'unitCost') setRegion('custom')
  }

  function applyRegion(r: string) {
    setRegion(r)
    if (r === 'custom') {
      const next = allocations.map(a => ({
        ...a, region: 'custom',
        unitCost: a.customUnitCost != null ? a.customUnitCost : a.unitCost,
      }))
      setAllocations(next)
      if (isSeries && seriesData) setSeriesData({ ...seriesData, allocations: next })
      scheduleAutoSave(next)
      return
    }
    const costs = DEFAULT_COST_PROFILES[r] ?? DEFAULT_COST_PROFILES.london
    const next = allocations.map(a => ({ ...a, region: r, unitCost: costs[a.bucket] ?? a.unitCost }))
    setAllocations(next)
    if (isSeries && seriesData) setSeriesData({ ...seriesData, allocations: next })
    scheduleAutoSave(next)
  }

  function updateAssetPct(pct: number) {
    setAssetPct(pct)
    setScenarios(prev => prev.map(s => s.id === activeId ? { ...s, assetPct: pct } : s))
    pendingAssetPct.current = pct
    if (assetPctTimer.current) clearTimeout(assetPctTimer.current)
    assetPctTimer.current = setTimeout(async () => {
      if (!activeIdRef.current) return
      await fetch(`/api/scenarios/${activeIdRef.current}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetPct: pct }),
      })
      pendingAssetPct.current = null
    }, 600)
  }

  function scheduleEpisodeSave(ep: number, patch: { shotsOverride?: number | null; adjustPct?: number }) {
    pendingEpisodeUpdates.current[ep] = { ...pendingEpisodeUpdates.current[ep], ...patch }
    if (episodeSaveTimer.current) clearTimeout(episodeSaveTimer.current)
    episodeSaveTimer.current = setTimeout(async () => {
      if (!activeIdRef.current) return
      const body = Object.entries(pendingEpisodeUpdates.current).map(([e, p]) => ({ episode: parseInt(e), ...p }))
      await fetch(`/api/scenarios/${activeIdRef.current}/episodes`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      pendingEpisodeUpdates.current = {}
    }, 600)
  }

  function handleEpisodeAdjust(ep: number, adjustPct: number) {
    if (!seriesData) return
    setSeriesData({
      ...seriesData,
      episodes: seriesData.episodes.map(e => e.episode === ep
        ? { ...e, adjustPct, effectiveShots: Math.round((e.shotsOverride ?? seriesData.baseEpisodeShots) * (1 + adjustPct / 100)) }
        : e
      ),
    })
    scheduleEpisodeSave(ep, { adjustPct })
  }

  function handleEpisodeShotsChange(ep: number, shotsOverride: number | null) {
    if (!seriesData) return
    setSeriesData({
      ...seriesData,
      episodes: seriesData.episodes.map(e => e.episode === ep
        ? { ...e, shotsOverride, effectiveShots: e.isEstimated
            ? Math.round((shotsOverride ?? seriesData.baseEpisodeShots) * (1 + e.adjustPct / 100))
            : (shotsOverride ?? seriesData.baseEpisodeShots) }
        : e
      ),
    })
    scheduleEpisodeSave(ep, { shotsOverride })
  }

  async function createScenario() {
    if (!newName.trim()) return
    await flushPendingSave()
    setCreating(true)
    const s: Scenario = await fetch(`/api/projects/${id}/scenarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName }),
    }).then(r => r.json())
    setScenarios(prev => [s, ...prev])
    activeIdRef.current = s.id
    setActiveId(s.id)
    setActiveEpisode(1)
    setSeriesData(null)
    if (isSeries) {
      await loadSeriesData(s.id)
    } else {
      await loadBuckets(s.id)
    }
    setNewName('')
    setShowNew(false)
    setCreating(false)
  }

  const totalProjectShots = project?.totalShots ?? 0

  // Derive active display values (series vs film)
  const activeEpData = isSeries && seriesData
    ? seriesData.episodes.find(e => e.episode === activeEpisode) ?? null
    : null

  const activeShotCounts = activeEpData ? activeEpData.shotCounts : shotCounts
  const activeTotalVfxScenes = activeEpData ? activeEpData.totalVfxScenes : totalVfxScenes
  const activeEpShots = activeEpData ? activeEpData.effectiveShots : totalProjectShots
  const scriptedEpCount = seriesData ? seriesData.episodes.filter(e => e.hasScript).length : 0

  const bucketRows = BUCKETS.map((bk) => {
    const alloc = allocations.find(a => a.bucket === bk.id)
    const sceneCount = activeShotCounts[bk.id] ?? 0
    const pct = activeTotalVfxScenes > 0 ? (sceneCount / activeTotalVfxScenes) * 100 : 0
    const estimatedShots = activeTotalVfxScenes > 0 ? Math.round((pct / 100) * activeEpShots) : 0
    const unitCost = alloc?.unitCost ?? 0
    const totalSpend = estimatedShots * unitCost
    return { bk, alloc, sceneCount, pct, estimatedShots, unitCost, totalSpend }
  })

  const grandTotal = bucketRows.reduce((s, r) => s + r.totalSpend, 0)
  const totalEstimatedShots = bucketRows.reduce((s, r) => s + r.estimatedShots, 0)
  const avgPerShot = totalEstimatedShots > 0 ? grandTotal / totalEstimatedShots : 0

  const chartData = bucketRows
    .filter(r => r.totalSpend > 0)
    .map(r => ({ name: r.alloc?.label || r.bk.label, value: r.totalSpend, color: r.bk.color }))

  if (loading) {
    return <div className="p-8 text-base" style={{ color: 'var(--color-muted)' }}>Loading...</div>
  }

  return (
    <div className="flex h-full">
      {/* Scenario list */}
      <div className="w-52 border-r shrink-0 flex flex-col" style={{ borderColor: 'var(--color-border)' }}>
        <div className="p-3 border-b" style={{ borderColor: 'var(--color-border)' }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--color-muted)' }}>Scenarios</span>
            <Button size="sm" variant="ghost" onClick={() => setShowNew(!showNew)}>+</Button>
          </div>
          {showNew && (
            <div className="space-y-1">
              <Input placeholder="Scenario name" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && createScenario()} />
              <Button size="sm" variant="primary" className="w-full" disabled={creating} onClick={createScenario}>
                {creating ? 'Creating...' : 'Create'}
              </Button>
            </div>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {scenarios.length === 0 ? (
            <p className="text-sm p-2" style={{ color: 'var(--color-muted)' }}>No scenarios yet.</p>
          ) : scenarios.map((s) => (
            <div
              key={s.id}
              onClick={() => selectScenario(s)}
              className="rounded px-3 py-2 cursor-pointer mb-1 text-sm transition-colors"
              style={{
                color: activeId === s.id ? 'var(--color-accent)' : 'var(--color-foreground)',
                backgroundColor: activeId === s.id ? 'rgba(93,211,211,0.1)' : undefined,
                border: activeId === s.id ? '1px solid rgba(93,211,211,0.3)' : '1px solid transparent',
              }}
            >
              {s.name}
            </div>
          ))}
        </div>
        {scenarios.length === 0 && (
          <div className="p-3">
            <Button size="sm" variant="primary" className="w-full" onClick={() => setShowNew(true)}>+ New Scenario</Button>
          </div>
        )}
      </div>

      {/* Main editor */}
      {!activeId ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-base mb-3" style={{ color: 'var(--color-muted)' }}>Create a scenario to start building your ballpark.</p>
            <Button variant="primary" onClick={() => setShowNew(true)}>+ New Scenario</Button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex overflow-hidden">
          {/* Bucket table */}
          <div className="flex-1 overflow-y-auto p-6">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-bold" style={{ color: 'var(--color-foreground)' }}>
                  {scenarios.find(s => s.id === activeId)?.name}
                </h2>
                <p className="text-sm mt-0.5" style={{ color: 'var(--color-muted)' }}>
                  {isSeries
                    ? `${numEpisodes}-episode series · ${seriesData ? seriesData.episodes.filter(e => e.hasScript).length : 0} scripted`
                    : `${activeTotalVfxScenes} VFX scenes tagged · breakdown from script analysis`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm" style={{ color: 'var(--color-muted)' }}>Region defaults:</span>
                  <Select className="w-56" value={region} onChange={(e) => applyRegion(e.target.value)}>
                    <option value="custom">Custom</option>
                    {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </Select>
                </div>
                <span
                  className="text-sm font-mono transition-opacity"
                  style={{
                    color: saveStatus === 'saved' ? 'var(--color-success)' : 'var(--color-muted)',
                    opacity: saveStatus === 'idle' ? 0 : 1,
                  }}
                >
                  {saveStatus === 'saving' ? '// saving...' : '// saved ✓'}
                </span>
              </div>
            </div>

            {/* Episode tabs (series only) */}
            {isSeries && seriesData && (
              <>
                <div className="flex gap-1 mb-4 pb-3 flex-wrap border-b" style={{ borderColor: 'var(--color-border)' }}>
                  {seriesData.episodes.map(ep => (
                    <button
                      key={ep.episode}
                      onClick={() => setActiveEpisode(ep.episode)}
                      className="px-3 py-1 font-mono text-xs rounded transition-all"
                      style={{
                        color: activeEpisode === ep.episode
                          ? (ep.hasScript ? 'var(--color-accent)' : 'rgba(245,160,40,0.9)')
                          : 'var(--color-muted)',
                        backgroundColor: activeEpisode === ep.episode
                          ? (ep.hasScript ? 'rgba(93,211,211,0.12)' : 'rgba(245,160,40,0.1)')
                          : undefined,
                        border: `1px solid ${activeEpisode === ep.episode
                          ? (ep.hasScript ? 'rgba(93,211,211,0.4)' : 'rgba(245,160,40,0.4)')
                          : 'transparent'}`,
                      }}
                    >
                      EP {String(ep.episode).padStart(2, '0')}{ep.isEstimated ? ' ~' : ''}
                    </button>
                  ))}
                </div>

                {/* Per-episode shots control */}
                {activeEpData && (
                  <div className="flex items-center gap-3 mb-4">
                    <span className="text-sm" style={{ color: 'var(--color-muted)' }}>
                      EP {activeEpisode} shots:
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="bg-transparent font-mono text-sm text-right w-20 focus:outline-none border-b border-transparent focus:border-[#383951]"
                      style={{ color: 'var(--color-foreground)' }}
                      value={(activeEpData.shotsOverride ?? seriesData.baseEpisodeShots).toLocaleString('en-US')}
                      onFocus={e => e.target.select()}
                      onChange={e => {
                        const val = parseInt(e.target.value.replace(/[^0-9]/g, ''), 10)
                        handleEpisodeShotsChange(activeEpisode, isNaN(val) ? null : val)
                      }}
                    />
                    {activeEpData.shotsOverride != null && (
                      <button
                        className="text-xs"
                        style={{ color: 'var(--color-muted)' }}
                        onClick={() => handleEpisodeShotsChange(activeEpisode, null)}
                      >
                        reset to {seriesData.baseEpisodeShots}
                      </button>
                    )}
                  </div>
                )}

                {/* Estimate notice + adjustment slider */}
                {activeEpData?.isEstimated && (
                  <div className="mb-4 px-4 py-3 rounded" style={{ backgroundColor: 'rgba(245,160,40,0.06)', border: '1px solid rgba(245,160,40,0.25)' }}>
                    {scriptedEpCount > 0 ? (
                      <>
                        <p className="font-mono text-xs mb-3" style={{ color: 'rgba(245,160,40,0.85)' }}>
                          ~ EP {activeEpisode} — no script. Distribution averaged from {scriptedEpCount} scripted episode{scriptedEpCount !== 1 ? 's' : ''}.
                        </p>
                        <div className="flex items-center gap-3">
                          <span className="text-xs shrink-0" style={{ color: 'var(--color-muted)' }}>Complexity adjust:</span>
                          <input
                            type="range"
                            min={-50}
                            max={50}
                            step={5}
                            value={activeEpData.adjustPct}
                            onChange={e => handleEpisodeAdjust(activeEpisode, parseInt(e.target.value))}
                            className="flex-1"
                            style={{ accentColor: 'var(--color-accent)' }}
                          />
                          <span className="font-mono text-xs w-12 text-right shrink-0" style={{ color: 'var(--color-foreground)' }}>
                            {activeEpData.adjustPct > 0 ? '+' : ''}{activeEpData.adjustPct}%
                          </span>
                        </div>
                      </>
                    ) : (
                      <p className="font-mono text-xs" style={{ color: 'rgba(245,160,40,0.85)' }}>
                        ~ EP {activeEpisode} — no script. Upload and parse at least one episode script to enable distribution estimates.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Column headers */}
            <div
              className="grid font-bold uppercase tracking-widest mb-2 px-4"
              style={{
                gridTemplateColumns: '16px 1fr 1.6fr 52px 44px 72px 104px 110px',
                color: 'var(--color-muted)',
                fontSize: '11px',
              }}
            >
              <span />
              <span>Name</span>
              <span>Description</span>
              <span className="text-center">Scenes</span>
              <span className="text-center">%</span>
              <span className="text-center">Shots</span>
              <span className="text-right">Shot Cost</span>
              <span className="text-right">Total Spend</span>
            </div>

            <div className="space-y-1.5">
              {bucketRows.map(({ bk, alloc, sceneCount, pct, estimatedShots, unitCost, totalSpend }) => {
                if (!alloc) return null
                const displayLabel = alloc.label ?? bk.label
                const displayDesc = alloc.description ?? bk.description
                const isEstimatedRow = activeEpData?.isEstimated
                return (
                  <div
                    key={bk.id}
                    className="grid items-center gap-3 rounded border px-4 py-3"
                    style={{
                      gridTemplateColumns: '16px 1fr 1.6fr 52px 44px 72px 104px 110px',
                      borderColor: 'var(--color-border)',
                      backgroundColor: 'var(--color-surface)',
                      opacity: isEstimatedRow && sceneCount === 0 ? 0.4 : 1,
                    }}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: bk.color }} />
                    <input
                      className="bg-transparent font-mono text-sm font-semibold focus:outline-none border-b border-transparent focus:border-b focus:border-[#383951] transition-colors truncate"
                      style={{ color: 'var(--color-foreground)' }}
                      value={displayLabel}
                      placeholder={bk.label}
                      onChange={(e) => updateField(bk.id, 'label', e.target.value || null)}
                    />
                    <input
                      className="bg-transparent font-mono text-sm focus:outline-none border-b border-transparent focus:border-b focus:border-[#383951] transition-colors truncate"
                      style={{ color: 'var(--color-muted)' }}
                      value={displayDesc}
                      placeholder={bk.description}
                      onChange={(e) => updateField(bk.id, 'description', e.target.value || null)}
                    />
                    <div className="text-center">
                      <span className="text-base font-bold font-mono" style={{ color: sceneCount > 0 ? 'var(--color-foreground)' : 'var(--color-border)' }}>
                        {isEstimatedRow ? '~' : sceneCount > 0 ? sceneCount : '—'}
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-sm font-mono" style={{ color: pct > 0 ? 'var(--color-muted-bright)' : 'var(--color-border)' }}>
                        {pct > 0 ? `${pct.toFixed(0)}%` : '—'}
                      </span>
                    </div>
                    <div className="text-center">
                      <span className="text-base font-bold font-mono" style={{ color: estimatedShots > 0 ? 'var(--color-accent)' : 'var(--color-border)' }}>
                        {estimatedShots > 0 ? estimatedShots.toLocaleString('en-US') : '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-end">
                      <input
                        type="text"
                        inputMode="numeric"
                        className="bg-transparent font-mono text-sm text-right w-full focus:outline-none border-b border-transparent focus:border-[#383951] transition-colors"
                        style={{ color: 'var(--color-foreground)' }}
                        value={unitCost === 0 ? '' : unitCost.toLocaleString('en-US')}
                        onFocus={e => e.target.select()}
                        onChange={(e) => updateField(bk.id, 'unitCost', parseInt(e.target.value.replace(/[^0-9]/g, ''), 10) || 0)}
                      />
                    </div>
                    <div className="text-right">
                      <span className="text-base font-bold font-mono" style={{ color: totalSpend > 0 ? 'var(--color-accent)' : 'var(--color-border)' }}>
                        {totalSpend > 0 ? formatCurrency(totalSpend) : '—'}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>

            {!isSeries && totalVfxScenes === 0 && (
              <p className="mt-6 text-sm" style={{ color: 'var(--color-muted)' }}>
                // no VFX scenes tagged yet — assign buckets in Script Breakdown to populate this view
              </p>
            )}
          </div>

          {/* Right summary panel */}
          <div className="w-64 border-l p-4 shrink-0 overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
            <h3 className="text-sm font-semibold uppercase tracking-wider mb-4" style={{ color: 'var(--color-muted)' }}>
              {isSeries ? `EP ${activeEpisode} Summary` : 'Ballpark Summary'}
            </h3>

            <div className="rounded-lg border p-3 mb-3 text-center" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
              <p className="text-3xl font-bold" style={{ color: 'var(--color-accent)' }}>{formatCurrency(grandTotal)}</p>
              <p className="text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
                {isSeries ? `EP ${activeEpisode} Shot Spend` : 'Shot Spend'}
              </p>
              {totalEstimatedShots > 0 && (
                <p className="text-sm mt-2" style={{ color: 'var(--color-muted)' }}>
                  Avg {formatCurrency(avgPerShot)}<span> / shot</span>
                </p>
              )}
            </div>

            {/* Series total breakdown */}
            {isSeries && seriesData && (
              <div className="rounded-lg border p-3 mb-3" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
                <p className="font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)', fontSize: '11px' }}>Series Shot Spend</p>
                <div className="space-y-1">
                  {seriesData.episodes.map(ep => {
                    const epSpend = calcEpSpend(ep, allocations)
                    return (
                      <div key={ep.episode} className="flex items-center justify-between text-xs">
                        <button
                          className="font-mono"
                          style={{ color: ep.episode === activeEpisode ? 'var(--color-accent)' : ep.isEstimated ? 'var(--color-muted)' : 'var(--color-foreground)' }}
                          onClick={() => setActiveEpisode(ep.episode)}
                        >
                          EP {String(ep.episode).padStart(2, '0')}{ep.isEstimated ? ' ~' : ''}
                        </button>
                        <span style={{ color: 'var(--color-foreground)' }}>{formatCurrency(epSpend)}</span>
                      </div>
                    )
                  })}
                </div>
                <div className="border-t mt-2 pt-2 flex justify-between text-xs font-bold" style={{ borderColor: 'var(--color-border)' }}>
                  <span style={{ color: 'var(--color-muted)' }}>Series Total</span>
                  <span style={{ color: 'var(--color-accent)' }}>
                    {formatCurrency(seriesData.episodes.reduce((s, ep) => s + calcEpSpend(ep, allocations), 0))}
                  </span>
                </div>
              </div>
            )}

            {/* Assets estimate */}
            <div className="rounded-lg border p-3 mb-4" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
              <div className="flex items-center justify-between mb-2">
                <p className="font-bold uppercase tracking-widest" style={{ color: 'var(--color-muted)', fontSize: '11px' }}>Assets Estimate</p>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    inputMode="numeric"
                    className="bg-transparent font-mono text-xs text-right w-10 focus:outline-none border-b border-transparent focus:border-[#383951]"
                    style={{ color: 'var(--color-foreground)' }}
                    value={assetPct}
                    onFocus={e => e.target.select()}
                    onChange={e => updateAssetPct(parseFloat(e.target.value) || 0)}
                  />
                  <span className="text-xs" style={{ color: 'var(--color-muted)' }}>%</span>
                </div>
              </div>
              <p className="text-2xl font-bold font-mono" style={{ color: 'var(--color-foreground)' }}>
                {isSeries && seriesData
                  ? formatCurrency(seriesData.episodes.reduce((s, ep) => s + calcEpSpend(ep, allocations), 0) * assetPct / 100)
                  : formatCurrency(grandTotal * assetPct / 100)}
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-muted)' }}>
                {isSeries ? 'of series shot spend' : 'of shot spend'}
              </p>
            </div>

            {!isSeries && totalVfxScenes > 0 && (
              <div className="rounded-lg border p-3 mb-4" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
                <p className="font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)', fontSize: '11px' }}>VFX Scenes</p>
                <p className="text-2xl font-bold font-mono" style={{ color: 'var(--color-foreground)' }}>{totalVfxScenes}</p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--color-muted)' }}>from script breakdown</p>
              </div>
            )}

            {isSeries && activeEpData && activeEpData.totalVfxScenes > 0 && (
              <div className="rounded-lg border p-3 mb-4" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
                <p className="font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)', fontSize: '11px' }}>VFX Scenes EP {activeEpisode}</p>
                <p className="text-2xl font-bold font-mono" style={{ color: 'var(--color-foreground)' }}>
                  {activeEpData.isEstimated ? '~' : ''}{Math.round(activeEpData.totalVfxScenes)}
                </p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--color-muted)' }}>
                  {activeEpData.isEstimated ? 'estimated average' : 'from script breakdown'}
                </p>
              </div>
            )}

            {chartData.length > 0 && (
              <div className="mb-4" style={{ height: 160 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={chartData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" paddingAngle={2}>
                      {chartData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Pie>
                    <Tooltip
                      formatter={(v) => formatCurrency(Number(v))}
                      contentStyle={{ backgroundColor: '#2e2f45', border: '1px solid #383951', borderRadius: 6, fontSize: 13 }}
                      labelStyle={{ color: '#f5f7ff' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="space-y-2">
              {bucketRows.filter(r => r.estimatedShots > 0).map(({ bk, alloc, estimatedShots, totalSpend }) => (
                <div key={bk.id} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: bk.color }} />
                    <span className="truncate" style={{ color: 'var(--color-muted)' }}>
                      {alloc?.label || bk.label.split('/')[0].trim()}
                    </span>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <span style={{ color: 'var(--color-foreground)' }}>{formatCurrency(totalSpend)}</span>
                    <span className="ml-1" style={{ color: 'var(--color-muted)' }}>({estimatedShots}sh)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
