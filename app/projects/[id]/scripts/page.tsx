'use client'
import { use, useCallback, useEffect, useRef, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { KeywordEditor } from '@/components/KeywordEditor'
import { BUCKETS, ASSET_TYPES } from '@/lib/constants'
import { formatCurrency } from '@/lib/utils'

interface Scene {
  id: string
  sceneNumber: string
  intExt: string
  location: string
  timeOfDay: string
  description: string
  vfxSummary: string | null
  isVfxScene: boolean
  keywords: string
  bucket: string | null
  pageCount: number
}

interface Script {
  id: string
  episodeNumber: number | null
  filename: string
  parsedAt: string | null
  createdAt: string
  scenes: Scene[]
}

interface VfxAsset {
  id: string
  name: string
  assetType: string
  estimatedBuildCost: number
}

interface ScenarioOption {
  id: string
  name: string
  bucketAllocations: { bucket: string; unitCost: number; label?: string | null }[]
}


const SHOTS_PER_PAGE = 12

function computeSceneEstimates(
  scenes: Scene[],
  scenario: ScenarioOption,
  vfxDensityPct: number,
): Record<string, { shots: number; cost: number }> {
  const densityFactor = Math.min(100, Math.max(0, vfxDensityPct)) / 100
  const result: Record<string, { shots: number; cost: number }> = {}
  for (const s of scenes) {
    if (!s.isVfxScene || !s.bucket) continue
    const alloc = scenario.bucketAllocations.find(a => a.bucket === s.bucket)
    const shots = Math.round((s.pageCount > 0 ? s.pageCount : 1.0) * SHOTS_PER_PAGE * densityFactor)
    result[s.id] = { shots, cost: shots * (alloc?.unitCost ?? 0) }
  }
  return result
}

function formatPageCount(pc: number): string {
  const eighths = Math.round(pc * 8)
  const whole = Math.floor(eighths / 8)
  const rem = eighths % 8
  if (rem === 0) return whole > 0 ? whole.toString() : '0'
  if (whole === 0) return `${rem}/8`
  return `${whole} ${rem}/8`
}

function abbrev(s: string, n = 10): string {
  return s.length <= n ? s : s.slice(0, n).trimEnd() + '…'
}

function naturalSort(scenes: Scene[]): Scene[] {
  return [...scenes].sort((a, b) => {
    const parse = (s: string): [number, string] => {
      const m = s.match(/^(\d+)(.*)$/)
      return m ? [parseInt(m[1], 10), m[2].toLowerCase()] : [0, s.toLowerCase()]
    }
    const [an, as_] = parse(a.sceneNumber)
    const [bn, bs] = parse(b.sceneNumber)
    return an !== bn ? an - bn : as_.localeCompare(bs)
  })
}

function ScriptCard({
  s, selected, parsing, onSelect, onParse,
}: {
  s: Script; selected: boolean; parsing: boolean
  onSelect: () => void; onParse: (e: React.MouseEvent) => void
}) {
  return (
    <div
      onClick={onSelect}
      className="rounded p-2.5 cursor-pointer mb-1 transition-colors"
      style={{
        backgroundColor: selected ? 'var(--color-surface-raised)' : undefined,
        border: selected ? '1px solid var(--color-accent)' : '1px solid transparent',
      }}
    >
      <p className="text-sm font-medium truncate" style={{ color: 'var(--color-foreground)' }}>{s.filename}</p>
      <div className="flex items-center gap-2 mt-1">
        {s.parsedAt ? <Badge variant="success">Parsed</Badge> : <Badge variant="warning">Not parsed</Badge>}
        {s.scenes.length > 0 && <span className="text-sm" style={{ color: 'var(--color-muted)' }}>{s.scenes.length} scenes</span>}
      </div>
      {!s.parsedAt && (
        <Button size="sm" variant="primary" className="mt-2 w-full" disabled={parsing} onClick={onParse}>
          {parsing ? 'Parsing...' : 'Parse with AI'}
        </Button>
      )}
      {s.parsedAt && (
        <Button size="sm" variant="ghost" className="mt-2 w-full text-sm" disabled={parsing} onClick={onParse}>
          {parsing ? 'Re-parsing...' : 'Re-parse'}
        </Button>
      )}
    </div>
  )
}

function AssetCard({ asset, onEdit, onDelete }: {
  asset: VfxAsset; onEdit: () => void; onDelete: () => void
}) {
  const typeLabel = ASSET_TYPES.find(t => t.id === asset.assetType)?.label ?? asset.assetType.replace(/_/g, ' ')
  return (
    <div
      className="rounded border p-2 mb-1.5 group/asset relative"
      style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
    >
      <p className="text-xs font-medium pr-8 leading-snug" style={{ color: 'var(--color-foreground)' }}>{asset.name}</p>
      <p className="text-[10px] mt-0.5 font-mono uppercase tracking-wide" style={{ color: 'var(--color-muted)' }}>{typeLabel}</p>
      <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 group-hover/asset:opacity-100 transition-opacity">
        <button
          onClick={onEdit}
          className="text-xs px-1 leading-none hover:opacity-80 transition-opacity"
          style={{ color: 'var(--color-muted)' }}
          title="Edit"
        >✎</button>
        <button
          onClick={onDelete}
          className="text-xs px-1 leading-none hover:opacity-80 transition-opacity"
          style={{ color: 'var(--color-danger)' }}
          title="Delete"
        >×</button>
      </div>
    </div>
  )
}

function AssetEditCard({ draft, onChange, onSave, onCancel, isNew }: {
  draft: { name: string; assetType: string }
  onChange: (d: { name: string; assetType: string }) => void
  onSave: () => void
  onCancel: () => void
  isNew?: boolean
}) {
  return (
    <div
      className="rounded border p-2 mb-1.5"
      style={{ borderColor: 'var(--color-accent)', backgroundColor: 'rgba(93,211,211,0.04)' }}
    >
      <input
        autoFocus
        placeholder="Asset name..."
        value={draft.name}
        onChange={e => onChange({ ...draft, name: e.target.value })}
        onKeyDown={e => { if (e.key === 'Enter' && draft.name.trim()) onSave(); if (e.key === 'Escape') onCancel() }}
        className="w-full bg-transparent text-xs mb-2 focus:outline-none border-b pb-1"
        style={{ color: 'var(--color-foreground)', borderColor: 'rgba(93,211,211,0.3)' }}
      />
      <select
        value={draft.assetType}
        onChange={e => onChange({ ...draft, assetType: e.target.value })}
        className="w-full bg-[#1e1f2e] border text-xs px-1.5 py-1 mb-2 focus:outline-none"
        style={{ color: 'var(--color-muted)', borderColor: 'var(--color-border)' }}
      >
        {ASSET_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      <div className="flex gap-1.5">
        <button
          onClick={onSave}
          disabled={!draft.name.trim()}
          className="text-xs px-2 py-0.5 rounded font-medium transition-opacity"
          style={{ backgroundColor: 'var(--color-accent)', color: '#1e1f2e', opacity: draft.name.trim() ? 1 : 0.4 }}
        >
          {isNew ? 'Add' : 'Save'}
        </button>
        <button
          onClick={onCancel}
          className="text-xs px-2 py-0.5 rounded"
          style={{ color: 'var(--color-muted)', border: '1px solid var(--color-border)' }}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

export default function ScriptsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [scripts, setScripts] = useState<Script[]>([])
  const [assets, setAssets] = useState<VfxAsset[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [parsing, setParsing] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'vfx'>('vfx')
  const [search, setSearch] = useState('')
  const [selectedScript, setSelectedScript] = useState<string | null>(null)
  const [updating, setUpdating] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState<string | null>(null)
  const [bucketLabels, setBucketLabels] = useState<Record<string, string>>({})
  const [numEpisodes, setNumEpisodes] = useState(1)
  const [isSeries, setIsSeries] = useState(false)
  const [pendingEpisode, setPendingEpisode] = useState(1)
  const [scenarios, setScenarios] = useState<ScenarioOption[]>([])
  const [selectedScenarioId, setSelectedScenarioId] = useState<string | null>(null)
  const [projectTotalShots, setProjectTotalShots] = useState(0)
  const [vfxDensityPct, setVfxDensityPct] = useState(50)

  // Asset editing state
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null)
  const [assetDraft, setAssetDraft] = useState({ name: '', assetType: 'OTHER' })

  // Keyword editing state
  const [editingKwSceneId, setEditingKwSceneId] = useState<string | null>(null)
  const [allProjectKeywords, setAllProjectKeywords] = useState<string[]>([])

  const pendingEpisodeRef = useRef(1)
  useEffect(() => { pendingEpisodeRef.current = pendingEpisode }, [pendingEpisode])

  const MIN_COL_WIDTH = 40
  const COL_WIDTHS_KEY = 'scriptBreakdownColWidths_v2'
  function getDefaultColWidths(): Record<string, number> {
    const available = typeof window !== 'undefined'
      ? Math.max(window.innerWidth - 700, 500)
      : 780
    const fixed = { sceneNum: 44, intExt: 80, time: 110, pages: 56, vfx: 72, estShots: 72, estCost: 96 }
    const bucketW = 62
    const fixedTotal = Object.values(fixed).reduce((s, w) => s + w, 0) + BUCKETS.length * bucketW
    const flex = Math.max(available - fixedTotal, 200)
    return {
      ...fixed,
      location: Math.round(flex * 0.35),
      ...Object.fromEntries(BUCKETS.map(b => [b.id, bucketW])),
      summary: Math.round(flex * 0.65),
    }
  }
  const [colWidths, setColWidths] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(COL_WIDTHS_KEY)
      if (saved) return { ...getDefaultColWidths(), ...JSON.parse(saved) }
    } catch {}
    return getDefaultColWidths()
  })
  const resizingRef = useRef<{ col: string; startX: number; startWidth: number } | null>(null)
  function startResize(col: string, startWidth: number, e: React.MouseEvent) {
    e.preventDefault()
    resizingRef.current = { col, startX: e.clientX, startWidth }
    document.body.style.cursor = 'col-resize'
    function onMove(ev: MouseEvent) {
      if (!resizingRef.current) return
      const newW = Math.max(MIN_COL_WIDTH, startWidth + ev.clientX - resizingRef.current.startX)
      setColWidths(prev => {
        const next = { ...prev, [col]: newW }
        try { localStorage.setItem(COL_WIDTHS_KEY, JSON.stringify(next)) } catch {}
        return next
      })
    }
    function onUp() {
      resizingRef.current = null
      document.body.style.cursor = ''
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const load = useCallback(async () => {
    const [scriptsRes, projectRes, scenariosRes] = await Promise.all([
      fetch(`/api/projects/${id}/scripts`),
      fetch(`/api/projects/${id}`).then(r => r.json()),
      fetch(`/api/projects/${id}/scenarios`).then(r => r.ok ? r.json() : []),
    ])
    const scriptsData = await scriptsRes.json()
    setScripts(scriptsData)
    setAssets(projectRes.vfxAssets ?? [])

    const series = projectRes.showType === 'Series' || projectRes.showType === 'Mini-Series'
    setIsSeries(series)
    setNumEpisodes(projectRes.numEpisodes ?? 1)

    if (scriptsData.length > 0 && !selectedScript) setSelectedScript(scriptsData[0].id)

    const scenariosList: ScenarioOption[] = Array.isArray(scenariosRes) ? scenariosRes : []
    const allocs = scenariosList[0]?.bucketAllocations ?? []
    const labels: Record<string, string> = {}
    for (const bk of BUCKETS) {
      const alloc = allocs.find(a => a.bucket === bk.id)
      labels[bk.id] = alloc?.label || bk.label
    }
    setBucketLabels(labels)
    setScenarios(scenariosList)
    setProjectTotalShots(projectRes.totalShots ?? 0)
    setVfxDensityPct(projectRes.vfxDensityPct ?? 50)
    setSelectedScenarioId(prev => prev ?? (scenariosList[0]?.id ?? null))
    setLoading(false)
  }, [id, selectedScript])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    function onDensityUpdate(e: Event) {
      const { vfxDensityPct: pct } = (e as CustomEvent).detail
      setVfxDensityPct(pct)
    }
    window.addEventListener('vfx:densityUpdated', onDensityUpdate)
    return () => window.removeEventListener('vfx:densityUpdated', onDensityUpdate)
  }, [])

  async function loadKeywords() {
    if (allProjectKeywords.length > 0) return
    const kws: string[] = await fetch(`/api/projects/${id}/keywords`).then(r => r.json())
    setAllProjectKeywords(kws)
  }

  const onDrop = useCallback(async (files: File[]) => {
    const file = files[0]
    if (!file) return
    setUploading(true)
    setError('')
    const fd = new FormData()
    fd.append('file', file)
    if (isSeries) fd.append('episodeNumber', pendingEpisodeRef.current.toString())
    const res = await fetch(`/api/projects/${id}/scripts`, { method: 'POST', body: fd })
    if (!res.ok) { setError('Upload failed'); setUploading(false); return }
    await load()
    setUploading(false)
  }, [id, load, isSeries])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    multiple: false,
  })

  async function handleParse(scriptId: string) {
    setParsing(scriptId)
    setError('')
    const res = await fetch(`/api/scripts/${scriptId}/parse`, { method: 'POST' })
    const data = await res.json()
    if (!res.ok) { setError(data.error ?? 'Parse failed'); setParsing(null); return }
    await load()
    setParsing(null)
    setSelectedScript(scriptId)
  }

  async function patchScene(sceneId: string, patch: { isVfxScene?: boolean; bucket?: string | null }) {
    setUpdating(sceneId)
    setJustSaved(null)
    setScripts(prev => prev.map(s => ({
      ...s,
      scenes: s.scenes.map(sc => sc.id === sceneId ? { ...sc, ...patch } : sc),
    })))
    await fetch(`/api/scenes/${sceneId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    setUpdating(null)
    setJustSaved(sceneId)
    setTimeout(() => setJustSaved(null), 1200)
  }

  async function saveKeywords(sceneId: string, keywords: string[]) {
    const kwJson = JSON.stringify(keywords)
    setScripts(prev => prev.map(s => ({
      ...s,
      scenes: s.scenes.map(sc => sc.id === sceneId ? { ...sc, keywords: kwJson } : sc),
    })))
    await fetch(`/api/scenes/${sceneId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keywords: kwJson }),
    })
    setAllProjectKeywords(prev => {
      const merged = new Set([...prev, ...keywords])
      return [...merged].sort()
    })
  }

  // Asset CRUD
  async function addAsset() {
    if (!assetDraft.name.trim()) return
    const asset: VfxAsset = await fetch(`/api/projects/${id}/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(assetDraft),
    }).then(r => r.json())
    setAssets(prev => [...prev, asset])
    setEditingAssetId(null)
  }

  async function updateAsset(assetId: string) {
    if (!assetDraft.name.trim()) return
    const asset: VfxAsset = await fetch(`/api/assets/${assetId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(assetDraft),
    }).then(r => r.json())
    setAssets(prev => prev.map(a => a.id === assetId ? asset : a))
    setEditingAssetId(null)
  }

  async function deleteAsset(assetId: string) {
    setAssets(prev => prev.filter(a => a.id !== assetId))
    await fetch(`/api/assets/${assetId}`, { method: 'DELETE' })
  }

  function toggleVfx(scene: Scene) {
    if (scene.isVfxScene) {
      patchScene(scene.id, { isVfxScene: false, bucket: null })
    } else {
      patchScene(scene.id, { isVfxScene: true })
    }
  }

  function assignBucket(scene: Scene, bucketId: string) {
    if (!scene.isVfxScene) return
    patchScene(scene.id, { bucket: scene.bucket === bucketId ? null : bucketId })
  }

  const activeScript = scripts.find((s) => s.id === selectedScript)
  const selectedScenario = scenarios.find(s => s.id === selectedScenarioId) ?? null
  // Pass ALL scenes across every script so the season shot pool is divided correctly.
  // Estimates are keyed by scene ID so we only display the active episode's subset below.
  const allScenes = scripts.flatMap(s => s.scenes)
  const estimates = selectedScenario
    ? computeSceneEstimates(allScenes, selectedScenario, vfxDensityPct)
    : {}
  const activeSceneIds = new Set((activeScript?.scenes ?? []).map(s => s.id))
  const estimateTotals = Object.entries(estimates).reduce(
    (acc, [id, e]) => activeSceneIds.has(id)
      ? { shots: acc.shots + e.shots, cost: acc.cost + e.cost }
      : acc,
    { shots: 0, cost: 0 }
  )

  const visibleScenes = naturalSort(
    (activeScript?.scenes ?? []).filter((scene) => {
      const matchesFilter = filter === 'all' || scene.isVfxScene
      const matchesSearch = !search ||
        scene.location.toLowerCase().includes(search.toLowerCase()) ||
        scene.sceneNumber.includes(search) ||
        (scene.vfxSummary ?? '').toLowerCase().includes(search.toLowerCase())
      return matchesFilter && matchesSearch
    })
  )

  const vfxCount = activeScript?.scenes.filter((s) => s.isVfxScene).length ?? 0
  const totalCount = activeScript?.scenes.length ?? 0

  const episodeGroups = isSeries
    ? Array.from({ length: numEpisodes }, (_, i) => i + 1).map(ep => ({
        episode: ep,
        scripts: scripts.filter(s => s.episodeNumber === ep),
      }))
    : null
  const unassignedScripts = isSeries ? scripts.filter(s => s.episodeNumber === null) : []

  return (
    <div className="flex h-full">
      {/* Left panel */}
      <div className="w-64 border-r flex flex-col shrink-0" style={{ borderColor: 'var(--color-border)' }}>
        <div className="p-4 border-b" style={{ borderColor: 'var(--color-border)' }}>
          <h2 className="text-sm font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--color-muted)' }}>Scripts</h2>

          {isSeries && (
            <div className="mb-3">
              <label className="block font-mono text-[10px] uppercase tracking-widest mb-1.5" style={{ color: 'var(--color-muted)' }}>
                Upload for episode
              </label>
              <Select value={pendingEpisode} onChange={e => setPendingEpisode(parseInt(e.target.value))}>
                {Array.from({ length: numEpisodes }, (_, i) => i + 1).map(ep => (
                  <option key={ep} value={ep}>Episode {ep}</option>
                ))}
              </Select>
            </div>
          )}

          <div
            {...getRootProps()}
            className="border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors"
            style={{
              borderColor: isDragActive ? 'var(--color-accent)' : 'var(--color-border)',
              backgroundColor: isDragActive ? 'rgba(93,211,211,0.05)' : undefined,
            }}
          >
            <input {...getInputProps()} />
            {uploading ? (
              <p className="text-sm" style={{ color: 'var(--color-muted)' }}>Uploading...</p>
            ) : (
              <>
                <p className="text-sm font-medium mb-1" style={{ color: 'var(--color-foreground)' }}>
                  {isDragActive ? 'Drop PDF here' : 'Drop PDF script'}
                </p>
                <p className="text-sm" style={{ color: 'var(--color-muted)' }}>or click to browse</p>
              </>
            )}
          </div>
          {error && <p className="text-sm mt-2" style={{ color: 'var(--color-danger)' }}>{error}</p>}
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {loading ? (
            <p className="text-sm p-2" style={{ color: 'var(--color-muted)' }}>Loading...</p>
          ) : scripts.length === 0 ? (
            <p className="text-sm p-2" style={{ color: 'var(--color-muted)' }}>No scripts uploaded yet.</p>
          ) : isSeries ? (
            <>
              {episodeGroups!.map(({ episode, scripts: epScripts }) => (
                <div key={episode} className="mb-3">
                  <p className="font-mono text-[10px] uppercase tracking-widest px-1 mb-1" style={{ color: 'var(--color-muted)' }}>
                    // EP {String(episode).padStart(2, '0')}
                  </p>
                  {epScripts.length === 0 ? (
                    <p className="text-[11px] px-1 mb-1" style={{ color: 'var(--color-border)' }}>No script</p>
                  ) : (
                    epScripts.map(s => (
                      <ScriptCard
                        key={s.id} s={s} selected={selectedScript === s.id} parsing={parsing === s.id}
                        onSelect={() => setSelectedScript(s.id)}
                        onParse={(e) => { e.stopPropagation(); handleParse(s.id) }}
                      />
                    ))
                  )}
                </div>
              ))}
              {unassignedScripts.length > 0 && (
                <div className="mb-3">
                  <p className="font-mono text-[10px] uppercase tracking-widest px-1 mb-1" style={{ color: 'var(--color-muted)' }}>
                    // unassigned
                  </p>
                  {unassignedScripts.map(s => (
                    <ScriptCard
                      key={s.id} s={s} selected={selectedScript === s.id} parsing={parsing === s.id}
                      onSelect={() => setSelectedScript(s.id)}
                      onParse={(e) => { e.stopPropagation(); handleParse(s.id) }}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            scripts.map((s) => (
              <ScriptCard
                key={s.id} s={s} selected={selectedScript === s.id} parsing={parsing === s.id}
                onSelect={() => setSelectedScript(s.id)}
                onParse={(e) => { e.stopPropagation(); handleParse(s.id) }}
              />
            ))
          )}
        </div>
      </div>

      {/* Main: scene browser */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {!activeScript ? (
          <div className="flex-1 flex items-center justify-center" style={{ color: 'var(--color-muted)' }}>
            <p className="text-base">Upload and parse a script to see the scene breakdown</p>
          </div>
        ) : activeScript.scenes.length === 0 ? (
          <div className="flex-1 flex items-center justify-center flex-col gap-3">
            <p className="text-base" style={{ color: 'var(--color-muted)' }}>{activeScript.filename} — not yet parsed</p>
            <Button variant="primary" disabled={parsing === activeScript.id} onClick={() => handleParse(activeScript.id)}>
              {parsing === activeScript.id ? 'Parsing with Claude...' : 'Parse Script with AI'}
            </Button>
            {parsing === activeScript.id && (
              <p className="text-sm" style={{ color: 'var(--color-muted)' }}>Claude is reading the script... this may take 30–60 seconds</p>
            )}
          </div>
        ) : (
          <>
            <div className="border-b px-5 py-3 flex items-center gap-4" style={{ borderColor: 'var(--color-border)' }}>
              {isSeries && activeScript.episodeNumber != null && (
                <span className="font-mono text-[11px] uppercase tracking-widest px-2 py-0.5 rounded" style={{ color: 'var(--color-accent)', backgroundColor: 'rgba(93,211,211,0.1)', border: '1px solid rgba(93,211,211,0.3)' }}>
                  EP {String(activeScript.episodeNumber).padStart(2, '0')}
                </span>
              )}
              <div className="flex gap-1">
                <Button size="sm" variant={filter === 'all' ? 'primary' : 'secondary'} onClick={() => setFilter('all')}>
                  All ({totalCount})
                </Button>
                <Button size="sm" variant={filter === 'vfx' ? 'primary' : 'secondary'} onClick={() => setFilter('vfx')}>
                  VFX Only ({vfxCount})
                </Button>
              </div>
              <Input
                className="max-w-56"
                placeholder="Search scenes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {scenarios.length > 0 && (
                <div className="flex items-center gap-2 ml-auto">
                  <span className="font-mono text-[10px] uppercase tracking-widest shrink-0" style={{ color: 'var(--color-muted)' }}>Estimate via</span>
                  <select
                    value={selectedScenarioId ?? ''}
                    onChange={e => setSelectedScenarioId(e.target.value || null)}
                    className="border rounded text-xs px-2 py-1.5 focus:outline-none"
                    style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-foreground)', borderColor: 'var(--color-border)', minWidth: '140px' }}
                  >
                    <option value="">No estimate</option>
                    {scenarios.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-auto">
              <table className="text-sm" style={{ tableLayout: 'fixed', width: Object.values(colWidths).reduce((s, w) => s + w, 0) }}>
                <colgroup>
                  <col style={{ width: colWidths.sceneNum }} />
                  <col style={{ width: colWidths.intExt }} />
                  <col style={{ width: colWidths.location }} />
                  <col style={{ width: colWidths.time }} />
                  <col style={{ width: colWidths.pages }} />
                  <col style={{ width: colWidths.vfx }} />
                  {BUCKETS.map(b => <col key={b.id} style={{ width: colWidths[b.id] }} />)}
                  <col style={{ width: colWidths.summary }} />
                  {selectedScenario && <col style={{ width: colWidths.estShots }} />}
                  {selectedScenario && <col style={{ width: colWidths.estCost }} />}
                </colgroup>
                <thead className="sticky top-0 z-10" style={{ backgroundColor: 'var(--color-background)' }}>
                  <tr>
                    <th className="px-4 pr-2 py-2.5 text-left font-medium whitespace-nowrap relative overflow-hidden" style={{ color: 'var(--color-muted)' }}>
                      #
                      <div className="absolute inset-y-0 right-0 w-2 cursor-col-resize z-20 flex items-center justify-center group/rh" onMouseDown={(e) => startResize('sceneNum', colWidths.sceneNum, e)}>
                        <div className="w-0.5 h-full opacity-20 group-hover/rh:opacity-100 transition-opacity border-l" style={{ borderColor: 'var(--color-accent)' }} />
                      </div>
                    </th>
                    <th className="pl-2 pr-1 py-2.5 text-left font-medium whitespace-nowrap relative overflow-hidden" style={{ color: 'var(--color-muted)' }}>
                      INT/EXT
                      <div className="absolute inset-y-0 right-0 w-2 cursor-col-resize z-20 flex items-center justify-center group/rh" onMouseDown={(e) => startResize('intExt', colWidths.intExt, e)}>
                        <div className="w-0.5 h-full opacity-20 group-hover/rh:opacity-100 transition-opacity border-l" style={{ borderColor: 'var(--color-accent)' }} />
                      </div>
                    </th>
                    <th className="py-2.5 text-left font-medium whitespace-nowrap relative overflow-hidden" style={{ color: 'var(--color-muted)', paddingLeft: '4px', paddingRight: '20px' }}>
                      Location
                      <div className="absolute inset-y-0 right-0 w-2 cursor-col-resize z-20 flex items-center justify-center group/rh" onMouseDown={(e) => startResize('location', colWidths.location, e)}>
                        <div className="w-0.5 h-full opacity-20 group-hover/rh:opacity-100 transition-opacity border-l" style={{ borderColor: 'var(--color-accent)' }} />
                      </div>
                    </th>
                    <th className="py-2.5 text-left font-medium whitespace-nowrap relative overflow-hidden" style={{ color: 'var(--color-muted)', paddingLeft: '20px', paddingRight: '4px' }}>
                      Time
                      <div className="absolute inset-y-0 right-0 w-2 cursor-col-resize z-20 flex items-center justify-center group/rh" onMouseDown={(e) => startResize('time', colWidths.time, e)}>
                        <div className="w-0.5 h-full opacity-20 group-hover/rh:opacity-100 transition-opacity border-l" style={{ borderColor: 'var(--color-accent)' }} />
                      </div>
                    </th>
                    <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap relative overflow-hidden" style={{ color: 'var(--color-muted)' }}>
                      Pgs
                      <div className="absolute inset-y-0 right-0 w-2 cursor-col-resize z-20 flex items-center justify-center group/rh" onMouseDown={(e) => startResize('pages', colWidths.pages, e)}>
                        <div className="w-0.5 h-full opacity-20 group-hover/rh:opacity-100 transition-opacity border-l" style={{ borderColor: 'var(--color-accent)' }} />
                      </div>
                    </th>
                    <th className="px-1 py-2.5 text-center font-medium whitespace-nowrap relative overflow-hidden" style={{ color: 'var(--color-muted)' }}>
                      VFX
                      <div className="absolute inset-y-0 right-0 w-2 cursor-col-resize z-20 flex items-center justify-center group/rh" onMouseDown={(e) => startResize('vfx', colWidths.vfx, e)}>
                        <div className="w-0.5 h-full opacity-20 group-hover/rh:opacity-100 transition-opacity border-l" style={{ borderColor: 'var(--color-accent)' }} />
                      </div>
                    </th>
                    {BUCKETS.map((b) => (
                      <th
                        key={b.id}
                        className="pl-1 pr-2 py-2.5 text-center font-bold relative overflow-hidden"
                        title={bucketLabels[b.id] ?? b.label}
                        style={{ color: b.color, fontSize: '11px', letterSpacing: '0.05em' }}
                      >
                        <div className="truncate">{abbrev(bucketLabels[b.id] ?? b.label)}</div>
                        <div className="absolute inset-y-0 right-0 w-2 cursor-col-resize z-20 flex items-center justify-center group/rh" onMouseDown={(e) => startResize(b.id, colWidths[b.id], e)}>
                          <div className="w-0.5 h-full opacity-20 group-hover/rh:opacity-100 transition-opacity border-l" style={{ borderColor: 'var(--color-accent)' }} />
                        </div>
                      </th>
                    ))}
                    <th className="px-4 py-2.5 text-left font-medium relative overflow-hidden" style={{ color: 'var(--color-muted)' }}>
                      Technical Summary / Keywords
                      <div className="absolute inset-y-0 right-0 w-2 cursor-col-resize z-20 flex items-center justify-center group/rh" onMouseDown={(e) => startResize('summary', colWidths.summary, e)}>
                        <div className="w-0.5 h-full opacity-20 group-hover/rh:opacity-100 transition-opacity border-l" style={{ borderColor: 'var(--color-accent)' }} />
                      </div>
                    </th>
                    {selectedScenario && (
                      <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap relative overflow-hidden" style={{ color: 'var(--color-muted)' }}>
                        Shots
                        <div className="absolute inset-y-0 right-0 w-2 cursor-col-resize z-20 flex items-center justify-center group/rh" onMouseDown={(e) => startResize('estShots', colWidths.estShots, e)}>
                          <div className="w-0.5 h-full opacity-20 group-hover/rh:opacity-100 transition-opacity border-l" style={{ borderColor: 'var(--color-accent)' }} />
                        </div>
                      </th>
                    )}
                    {selectedScenario && (
                      <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap relative overflow-hidden" style={{ color: 'var(--color-muted)' }}>
                        Cost
                        <div className="absolute inset-y-0 right-0 w-2 cursor-col-resize z-20 flex items-center justify-center group/rh" onMouseDown={(e) => startResize('estCost', colWidths.estCost, e)}>
                          <div className="w-0.5 h-full opacity-20 group-hover/rh:opacity-100 transition-opacity border-l" style={{ borderColor: 'var(--color-accent)' }} />
                        </div>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visibleScenes.map((scene) => {
                    const keywords: string[] = JSON.parse(scene.keywords || '[]')
                    const isUpdating = updating === scene.id
                    const isSaved = justSaved === scene.id
                    return (
                      <tr
                        key={scene.id}
                        className={`transition-colors hover:bg-[#2e2f45]${editingKwSceneId === scene.id ? ' relative z-20' : ''}`}
                        style={{
                          backgroundColor: isSaved
                            ? 'rgba(102,217,160,0.05)'
                            : scene.isVfxScene && !scene.bucket
                              ? 'rgba(245,160,40,0.09)'
                              : scene.isVfxScene ? 'rgba(93,211,211,0.03)' : undefined,
                          opacity: isUpdating ? 0.6 : 1,
                          transition: 'background-color 0.4s ease, opacity 0.15s ease',
                        }}
                      >
                        <td className="px-4 pr-2 py-2.5 font-mono font-bold overflow-hidden" style={{ color: 'var(--color-muted)' }}>
                          <span className="inline-flex items-center gap-1.5">
                            <span>{scene.sceneNumber}</span>
                            <span
                              className="font-bold"
                              style={{ color: 'var(--color-success)', visibility: isSaved ? 'visible' : 'hidden', fontSize: '11px' }}
                            >✓</span>
                          </span>
                        </td>
                        <td className="pl-2 pr-1 py-2.5 overflow-hidden" style={{ color: 'var(--color-muted)' }}>{scene.intExt}</td>
                        <td className="py-2.5 font-medium truncate overflow-hidden" style={{ color: 'var(--color-foreground)', paddingLeft: '4px', paddingRight: '20px' }} title={scene.location}>{scene.location}</td>
                        <td className="py-2.5 overflow-hidden" style={{ color: 'var(--color-muted)', paddingLeft: '20px', paddingRight: '4px' }}>{scene.timeOfDay}</td>
                        <td className="px-2 py-2.5 text-right font-mono overflow-hidden" style={{ color: 'var(--color-border)', fontSize: '11px' }}>
                          {formatPageCount(scene.pageCount)}
                        </td>
                        <td className="px-1 py-2.5 overflow-hidden text-center">
                          <button
                            onClick={() => toggleVfx(scene)}
                            disabled={isUpdating}
                            className="text-sm font-bold py-0.5 rounded transition-colors cursor-pointer w-9 inline-flex items-center justify-center"
                            style={{
                              color: scene.isVfxScene ? 'var(--color-accent)' : 'var(--color-muted)',
                              border: `1px solid ${scene.isVfxScene ? 'rgba(93,211,211,0.4)' : 'rgba(92,94,122,0.3)'}`,
                              backgroundColor: scene.isVfxScene ? 'rgba(93,211,211,0.08)' : undefined,
                              opacity: isUpdating ? 0.5 : 1,
                            }}
                          >
                            {scene.isVfxScene ? 'VFX' : '—'}
                          </button>
                        </td>
                        {BUCKETS.map((b) => (
                          <td key={b.id} className="px-2 pl-1 py-2.5 text-center overflow-hidden">
                            {scene.isVfxScene ? (
                              <button
                                onClick={() => assignBucket(scene, b.id)}
                                disabled={isUpdating}
                                title={bucketLabels[b.id] ?? b.label}
                                className="w-3.5 h-3.5 rounded-full inline-block transition-all cursor-pointer"
                                style={{
                                  backgroundColor: scene.bucket === b.id ? b.color : 'transparent',
                                  border: `2px solid ${scene.bucket === b.id ? b.color : 'rgba(150,150,180,0.2)'}`,
                                  boxShadow: scene.bucket === b.id ? `0 0 6px ${b.color}60` : undefined,
                                }}
                              />
                            ) : (
                              <span style={{ color: 'var(--color-border-muted)', fontSize: '12px' }}>·</span>
                            )}
                          </td>
                        ))}
                        <td className={`px-4 py-2.5${editingKwSceneId === scene.id ? '' : ' overflow-hidden'}`}>
                          {scene.isVfxScene ? (
                            <div>
                              {scene.description ? (
                                <p className="mb-1.5 text-sm" style={{ color: 'var(--color-muted)' }}>{scene.description.slice(0, 80)}{scene.description.length > 80 ? '…' : ''}</p>
                              ) : null}
                              {editingKwSceneId === scene.id ? (
                                <KeywordEditor
                                  initialTags={keywords}
                                  suggestions={allProjectKeywords}
                                  onSave={(tags) => saveKeywords(scene.id, tags)}
                                  onDone={() => setEditingKwSceneId(null)}
                                />
                              ) : (
                                <div
                                  className="flex flex-wrap gap-1 min-h-[20px] -mx-0.5 px-0.5 py-0.5 rounded cursor-pointer hover:bg-[#383951] transition-colors"
                                  onClick={() => { setEditingKwSceneId(scene.id); loadKeywords() }}
                                  title="Click to edit tags"
                                >
                                  {keywords.length > 0 ? (
                                    keywords.map((kw) => <Badge key={kw} variant="accent">{kw}</Badge>)
                                  ) : (
                                    <span className="text-[10px] italic" style={{ color: 'var(--color-border)' }}>+ add tags</span>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--color-muted)' }}>{scene.description.slice(0, 80)}{scene.description.length > 80 ? '…' : ''}</span>
                          )}
                        </td>
                        {selectedScenario && (() => {
                          const est = estimates[scene.id]
                          return (
                            <>
                              <td className="px-2 py-2.5 text-right font-mono overflow-hidden" style={{ color: est ? 'var(--color-muted)' : 'var(--color-border-muted)' }}>
                                {est ? est.shots.toLocaleString() : '—'}
                              </td>
                              <td className="px-2 py-2.5 text-right font-mono overflow-hidden" style={{ color: est ? 'var(--color-muted)' : 'var(--color-border-muted)' }}>
                                {est ? formatCurrency(est.cost) : '—'}
                              </td>
                            </>
                          )
                        })()}
                      </tr>
                    )
                  })}
                </tbody>
                {selectedScenario && estimateTotals.shots > 0 && (
                  <tfoot>
                    <tr style={{ backgroundColor: 'rgba(126,95,176,0.08)', borderTop: '1px solid var(--color-border)' }}>
                      <td
                        colSpan={6 + BUCKETS.length + 1}
                        className="px-4 py-2 text-xs font-mono uppercase tracking-widest"
                        style={{ color: 'var(--color-muted)' }}
                      >
                        {selectedScenario.name} — scene estimates
                        <span className="ml-2 normal-case tracking-normal" style={{ color: 'var(--color-border)' }}>
                          · 12 shots/page × {vfxDensityPct}% density × bucket unit cost
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right font-mono font-semibold" style={{ color: 'var(--color-muted)' }}>
                        {estimateTotals.shots.toLocaleString()}
                      </td>
                      <td className="px-2 py-2 text-right font-mono font-semibold" style={{ color: 'var(--color-muted)' }}>
                        {formatCurrency(estimateTotals.cost)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
              {visibleScenes.length === 0 && (
                <p className="text-center py-10 text-base" style={{ color: 'var(--color-muted)' }}>No scenes match your filter.</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Right panel: VFX Assets */}
      <div className="w-56 border-l flex flex-col shrink-0" style={{ borderColor: 'var(--color-border)' }}>
        <div className="px-3 py-2.5 border-b flex items-center justify-between shrink-0" style={{ borderColor: 'var(--color-border)' }}>
          <h3 className="font-mono text-[10px] uppercase tracking-widest" style={{ color: 'var(--color-muted)' }}>// VFX Assets</h3>
          <button
            onClick={() => { setAssetDraft({ name: '', assetType: 'OTHER' }); setEditingAssetId('new') }}
            disabled={editingAssetId !== null}
            className="font-mono text-[10px] px-1.5 py-0.5 rounded transition-opacity"
            style={{ color: 'var(--color-accent)', backgroundColor: 'rgba(93,211,211,0.08)', border: '1px solid rgba(93,211,211,0.2)', opacity: editingAssetId !== null ? 0.4 : 1 }}
          >
            + Add
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {editingAssetId === 'new' && (
            <AssetEditCard
              isNew
              draft={assetDraft}
              onChange={setAssetDraft}
              onSave={addAsset}
              onCancel={() => setEditingAssetId(null)}
            />
          )}
          {assets.length === 0 && editingAssetId !== 'new' && (
            <p className="font-mono text-[10px] px-1 mt-2" style={{ color: 'var(--color-border)' }}>No assets yet.</p>
          )}
          {assets.map(a =>
            editingAssetId === a.id ? (
              <AssetEditCard
                key={a.id}
                draft={assetDraft}
                onChange={setAssetDraft}
                onSave={() => updateAsset(a.id)}
                onCancel={() => setEditingAssetId(null)}
              />
            ) : (
              <AssetCard
                key={a.id}
                asset={a}
                onEdit={() => { setAssetDraft({ name: a.name, assetType: a.assetType }); setEditingAssetId(a.id) }}
                onDelete={() => deleteAsset(a.id)}
              />
            )
          )}
        </div>
      </div>
    </div>
  )
}
