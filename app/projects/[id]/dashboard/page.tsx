'use client'
import { use, useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BUCKETS, ASSET_TYPES, type BucketId } from '@/lib/constants'
import { formatCurrency } from '@/lib/utils'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis } from 'recharts'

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
  allocations: { bucket: BucketId; unitCost: number; label?: string | null }[]
  episodes: EpisodeData[]
}

interface EpisodeSpend {
  episode: number
  shots: number
  shotSpend: number
  assetSpend: number
  total: number
}

interface BudgetResult {
  shotSpend: number
  assetSpend: number
  laborTotal: number
  fringes: number
  kit: number
  travel: number
  misc: number
  additionalOverhead: number
  subtotal: number
  taxSaving: number
  grossTotal: number
  netTotal: number
  avgPerShot: number
  episodeBreakdown?: EpisodeSpend[]
}

interface Scenario {
  id: string
  name: string
  assetPct: number
  bucketAllocations: { bucket: BucketId; unitCost: number; label?: string | null }[]
  crewRoster: { role: string; ratePerWeek: number; phase: string; weeks: number }[]
  overheadConfig: { fringePct: number; kitPct: number; travelPct: number; miscPct: number } | null
  additionalSpends: { label: string; amount: number }[]
  taxIncentives: { region: string; ratePct: number }[]
  project: { totalShots: number; name: string; showType: string; numEpisodes: number }
}

function calcEpSpend(
  ep: EpisodeData,
  allocations: { bucket: BucketId; unitCost: number }[]
): number {
  const totalVfx = Object.values(ep.shotCounts).reduce((s, n) => s + n, 0)
  if (totalVfx === 0) return 0
  return allocations.reduce((sum, a) => {
    const pct = (ep.shotCounts[a.bucket] ?? 0) / totalVfx
    return sum + Math.round(pct * ep.effectiveShots) * a.unitCost
  }, 0)
}

function calcBudget(
  ballpark: Scenario,
  crew: Scenario,
  shotCounts: Record<string, number>,
  taxRateOverride?: number
): BudgetResult {
  const totalShots = ballpark.project.totalShots
  const totalVfxScenes = Object.values(shotCounts).reduce((s, n) => s + n, 0)
  const shotSpend = ballpark.bucketAllocations.reduce((sum, a) => {
    const sceneCount = shotCounts[a.bucket] ?? 0
    const pct = totalVfxScenes > 0 ? sceneCount / totalVfxScenes : 0
    const estimatedShots = Math.round(pct * totalShots)
    return sum + estimatedShots * a.unitCost
  }, 0)
  const assetSpend = shotSpend * ((ballpark.assetPct ?? 15) / 100)
  const laborTotal = crew.crewRoster.reduce((sum, c) => sum + c.ratePerWeek * c.weeks, 0)
  const oh = crew.overheadConfig ?? { fringePct: 12, kitPct: 3, travelPct: 5, miscPct: 2 }
  const fringes = laborTotal * (oh.fringePct / 100)
  const kit = laborTotal * (oh.kitPct / 100)
  const travel = laborTotal * (oh.travelPct / 100)
  const misc = laborTotal * (oh.miscPct / 100)
  const additionalTotal = (crew.additionalSpends ?? []).reduce((s, r) => s + r.amount, 0)
  const subtotal = shotSpend + assetSpend + laborTotal + fringes + kit + travel + misc + additionalTotal
  const taxRate = taxRateOverride ?? ballpark.taxIncentives.reduce((sum, t) => sum + t.ratePct, 0)
  const taxSaving = (shotSpend + assetSpend) * (taxRate / 100)
  return {
    shotSpend, assetSpend, laborTotal, fringes, kit, travel, misc,
    additionalOverhead: additionalTotal + kit + travel + misc,
    subtotal, taxSaving, grossTotal: subtotal, netTotal: subtotal - taxSaving,
    avgPerShot: totalShots > 0 ? shotSpend / totalShots : 0,
  }
}

function calcSeriesBudget(
  ballpark: Scenario,
  crew: Scenario,
  seriesData: SeriesData,
  taxRateOverride?: number
): BudgetResult {
  const allocations = ballpark.bucketAllocations
  const episodeBreakdown: EpisodeSpend[] = seriesData.episodes.map(ep => {
    const epShotSpend = calcEpSpend(ep, allocations)
    const epAssets = epShotSpend * ((ballpark.assetPct ?? 15) / 100)
    return {
      episode: ep.episode,
      shots: ep.effectiveShots,
      shotSpend: epShotSpend,
      assetSpend: epAssets,
      total: epShotSpend + epAssets,
    }
  })
  const shotSpend = episodeBreakdown.reduce((s, e) => s + e.shotSpend, 0)
  const assetSpend = episodeBreakdown.reduce((s, e) => s + e.assetSpend, 0)
  const laborTotal = crew.crewRoster.reduce((sum, c) => sum + c.ratePerWeek * c.weeks, 0)
  const oh = crew.overheadConfig ?? { fringePct: 12, kitPct: 3, travelPct: 5, miscPct: 2 }
  const fringes = laborTotal * (oh.fringePct / 100)
  const kit = laborTotal * (oh.kitPct / 100)
  const travel = laborTotal * (oh.travelPct / 100)
  const misc = laborTotal * (oh.miscPct / 100)
  const additionalTotal = (crew.additionalSpends ?? []).reduce((s, r) => s + r.amount, 0)
  const subtotal = shotSpend + assetSpend + laborTotal + fringes + kit + travel + misc + additionalTotal
  const taxRate = taxRateOverride ?? ballpark.taxIncentives.reduce((sum, t) => sum + t.ratePct, 0)
  const taxSaving = (shotSpend + assetSpend) * (taxRate / 100)
  const totalShots = seriesData.episodes.reduce((s, e) => s + e.effectiveShots, 0)
  return {
    shotSpend, assetSpend, laborTotal, fringes, kit, travel, misc,
    additionalOverhead: additionalTotal + kit + travel + misc,
    subtotal, taxSaving, grossTotal: subtotal, netTotal: subtotal - taxSaving,
    avgPerShot: totalShots > 0 ? shotSpend / totalShots : 0,
    episodeBreakdown,
  }
}

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map(r => r.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n')
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

function ScenRow({
  s, active, color, onClick,
}: {
  s: Scenario
  active: boolean
  color: 'teal' | 'purple' | 'blue'
  onClick: () => void
}) {
  const colors = {
    teal:   { text: 'var(--color-accent)', bg: 'rgba(93,211,211,0.10)',  border: 'rgba(93,211,211,0.35)' },
    purple: { text: 'var(--color-cta)',    bg: 'rgba(126,95,176,0.12)',  border: 'rgba(126,95,176,0.40)' },
    blue:   { text: 'var(--color-info)',   bg: 'rgba(128,128,200,0.10)', border: 'rgba(128,128,200,0.35)' },
  }[color]
  return (
    <div
      onClick={onClick}
      className="rounded px-2 py-1.5 cursor-pointer mb-0.5 text-sm truncate"
      style={{
        color: active ? colors.text : 'var(--color-foreground)',
        backgroundColor: active ? colors.bg : undefined,
        border: active ? `1px solid ${colors.border}` : '1px solid transparent',
      }}
    >
      {s.name}
    </div>
  )
}

export default function SummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [scenarios, setScenarios] = useState<Scenario[]>([])
  const [shotCountsMap, setShotCountsMap] = useState<Record<string, Record<string, number>>>({})
  const [seriesDataMap, setSeriesDataMap] = useState<Record<string, SeriesData>>({})
  const [assets, setAssets] = useState<{ assetType: string }[]>([])

  const [ballparkId, setBallparkId] = useState<string | null>(null)
  const [crewId, setCrewId] = useState<string | null>(null)

  const [showCompare, setShowCompare] = useState(false)
  const [cmpBallparkId, setCmpBallparkId] = useState<string | null>(null)
  const [cmpCrewId, setCmpCrewId] = useState<string | null>(null)

  const [loading, setLoading] = useState(true)
  const [taxRate, setTaxRate] = useState(0)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [showCsvMenu, setShowCsvMenu] = useState(false)
  const [shotsEditing, setShotsEditing] = useState(false)
  const [shotsInput, setShotsInput] = useState('')
  const [shotsSaving, setShotsSaving] = useState(false)

  const contentRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const data: Scenario[] = await fetch(`/api/projects/${id}/scenarios`).then(r => r.json())
    const [full, bucketsAll] = await Promise.all([
      Promise.all(data.map(s => fetch(`/api/scenarios/${s.id}`).then(r => r.json()))),
      Promise.all(data.map(s => fetch(`/api/scenarios/${s.id}/buckets`).then(r => r.ok ? r.json() : { shotCounts: {} }))),
    ])
    setScenarios(full)
    const countsMap: Record<string, Record<string, number>> = {}
    for (let i = 0; i < data.length; i++) countsMap[data[i].id] = bucketsAll[i].shotCounts ?? {}
    setShotCountsMap(countsMap)

    const firstProject = full[0]?.project
    const projectIsSeries = firstProject &&
      (firstProject.showType === 'Series' || firstProject.showType === 'Mini-Series')

    if (projectIsSeries) {
      const seriesAll = await Promise.all(
        data.map(s => fetch(`/api/scenarios/${s.id}/series`).then(r => r.ok ? r.json() : null))
      )
      const newSeriesMap: Record<string, SeriesData> = {}
      for (let i = 0; i < data.length; i++) {
        if (seriesAll[i]) newSeriesMap[data[i].id] = seriesAll[i]
      }
      setSeriesDataMap(newSeriesMap)
    }

    if (full.length > 0) {
      setBallparkId(prev => prev ?? full[0].id)
      setCrewId(prev => prev ?? full[0].id)
    }
    setLoading(false)
  }, [id])

  useEffect(() => { load() }, [load])

  // Re-fetch the selected crew scenario whenever it changes so the dashboard
  // always reflects the latest crew/overhead data (avoids stale initial-load cache).
  useEffect(() => {
    if (!crewId) return
    fetch(`/api/scenarios/${crewId}`)
      .then(r => r.ok ? r.json() : null)
      .then((fresh: Scenario | null) => {
        if (fresh) setScenarios(prev => prev.map(s => s.id === crewId ? fresh : s))
      })
      .catch(() => {})
  }, [crewId])

  useEffect(() => {
    function handler(e: Event) {
      const { projectId: pid, totalShots } = (e as CustomEvent<{ projectId: string; totalShots: number }>).detail
      if (pid !== id) return
      setScenarios(prev => prev.map(s => ({ ...s, project: { ...s.project, totalShots } })))
    }
    window.addEventListener('vfx:shotsUpdated', handler)
    return () => window.removeEventListener('vfx:shotsUpdated', handler)
  }, [id])

  useEffect(() => {
    fetch(`/api/projects/${id}/assets`)
      .then(r => r.ok ? r.json() : [])
      .then(setAssets)
  }, [id])

  const isSeries = scenarios.length > 0 &&
    (scenarios[0].project.showType === 'Series' || scenarios[0].project.showType === 'Mini-Series')

  const ballparkScenario = scenarios.find(s => s.id === ballparkId)
  const crewScenario = scenarios.find(s => s.id === crewId)
  const cmpBallpark = scenarios.find(s => s.id === cmpBallparkId)
  const cmpCrew = scenarios.find(s => s.id === cmpCrewId)

  useEffect(() => {
    if (ballparkScenario) {
      setTaxRate(ballparkScenario.taxIncentives.reduce((s, t) => s + t.ratePct, 0))
    }
  }, [ballparkId, ballparkScenario])

  function toggleCompare() {
    if (!showCompare) {
      setCmpBallparkId(ballparkId)
      setCmpCrewId(crewId)
    }
    setShowCompare(v => !v)
  }

  async function saveTax() {
    if (!ballparkId) return
    setSaving(true)
    await fetch(`/api/scenarios/${ballparkId}/tax`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(taxRate > 0 ? [{ region: 'Applied', ratePct: taxRate }] : []),
    })
    await load()
    setSaving(false)
  }

  async function saveShots(raw: number) {
    setShotsSaving(true)
    setShotsEditing(false)
    await fetch(`/api/projects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ totalShots: raw }),
    })
    setScenarios(prev => prev.map(s => ({ ...s, project: { ...s.project, totalShots: raw } })))
    window.dispatchEvent(new CustomEvent('vfx:shotsUpdated', { detail: { projectId: id, totalShots: raw } }))
    setShotsSaving(false)
  }

  async function exportPdf() {
    if (!contentRef.current || !ballparkScenario) return
    setExporting(true)
    try {
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'),
        import('html2canvas'),
      ])
      const el = contentRef.current
      const canvas = await html2canvas(el, {
        scale: 2, backgroundColor: '#1e1f2e', logging: false, useCORS: true,
        height: el.scrollHeight, windowHeight: el.scrollHeight,
      })
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      const pageW = pdf.internal.pageSize.getWidth()
      const pageH = pdf.internal.pageSize.getHeight()
      const imgH = (canvas.height * pageW) / canvas.width

      pdf.setFillColor(30, 31, 46)
      pdf.rect(0, 0, pageW, pageH, 'F')
      pdf.setFontSize(16); pdf.setTextColor(245, 247, 255)
      pdf.text(ballparkScenario.project.name, 14, 18)
      pdf.setFontSize(9); pdf.setTextColor(115, 117, 152)
      const subtitle = crewId !== ballparkId
        ? `Ballpark: ${ballparkScenario.name}  ·  Crew: ${crewScenario?.name ?? '—'}`
        : ballparkScenario.name
      pdf.text(`VFX Budget Summary  ·  ${subtitle}  ·  ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}`, 14, 25)

      const headerH = 30
      let heightLeft = imgH - (pageH - headerH)
      pdf.addImage(imgData, 'PNG', 0, headerH, pageW, imgH)
      while (heightLeft > 0) {
        pdf.addPage()
        pdf.setFillColor(30, 31, 46); pdf.rect(0, 0, pageW, pageH, 'F')
        pdf.addImage(imgData, 'PNG', 0, -(imgH - heightLeft), pageW, imgH)
        heightLeft -= pageH
      }
      pdf.save(`${ballparkScenario.project.name.replace(/\s+/g, '-').toLowerCase()}-vfx-summary.pdf`)
    } finally {
      setExporting(false)
    }
  }

  function exportSummaryCsv() {
    if (!ballparkScenario || !crewScenario || !activeBudget) return
    const counts = shotCountsMap[ballparkId ?? ''] ?? {}
    const rows: (string | number)[][] = [
      ['VFX Budget Summary'],
      ['Project', ballparkScenario.project.name],
      ['Ballpark Scenario', ballparkScenario.name],
      ['Crew Scenario', crewScenario.name],
      ['Generated', new Date().toLocaleDateString('en-GB')],
      [],
      ['LINE ITEMS', 'Amount (USD)'],
      ['Shot Spend', activeBudget.shotSpend],
      ['Assets Estimate', activeBudget.assetSpend],
      ['Base Labor', activeBudget.laborTotal],
      ['Fringes', activeBudget.fringes],
      ['Kit Rentals', activeBudget.kit],
      ['Travel & Living', activeBudget.travel],
      ['VFX Misc', activeBudget.misc],
      ['Gross Total', activeBudget.grossTotal],
      ['Tax Incentive Saving', activeBudget.taxSaving],
      ['Net Total', activeBudget.netTotal],
      [],
      ['COMPLEXITY MIX', 'VFX Scenes', '%', 'Est. Shots', 'Shot Cost (USD)', 'Total Spend (USD)'],
      ...BUCKETS.map(b => {
        const alloc = ballparkScenario.bucketAllocations.find(a => a.bucket === b.id)
        const sceneCount = counts[b.id] ?? 0
        const totalVfxSc = Object.values(counts).reduce((s: number, n: number) => s + n, 0)
        const pct = totalVfxSc > 0 ? (sceneCount / totalVfxSc) * 100 : 0
        const estimatedShots = totalVfxSc > 0 ? Math.round((pct / 100) * ballparkScenario.project.totalShots) : 0
        return [alloc?.label || b.label, sceneCount, `${pct.toFixed(0)}%`, estimatedShots, alloc?.unitCost ?? 0, estimatedShots * (alloc?.unitCost ?? 0)]
      }).filter(r => (r[1] as number) > 0),
      ...(activeBudget.episodeBreakdown ? [
        [],
        ['EPISODE BREAKDOWN', 'Shots', 'Shot Spend (USD)', 'Assets (USD)', 'Total (USD)'],
        ...activeBudget.episodeBreakdown.map(ep => [
          `EP ${String(ep.episode).padStart(2, '0')}`, ep.shots, ep.shotSpend, ep.assetSpend, ep.total,
        ]),
      ] : []),
    ]
    downloadCsv(`${ballparkScenario.project.name.replace(/\s+/g, '-')}-summary.csv`, rows)
  }

  async function exportCrewCsv() {
    if (!crewScenario || !crewId) return
    const [crewData, ovData, calData] = await Promise.all([
      fetch(`/api/scenarios/${crewId}/crew`).then(r => r.json()),
      fetch(`/api/scenarios/${crewId}/overhead`).then(r => r.json()),
      fetch(`/api/scenarios/${crewId}/calendar`).then(r => r.json()),
    ])
    const crew: { role: string; phase: string; ratePerWeek: number; weeks: number }[] = crewData ?? []
    const ov = ovData ?? { fringePct: 12, kitPct: 3, travelPct: 5, miscPct: 2 }
    const cal = calData ?? { prepWeeks: 0, shootWeeks: 0, postWeeks: 0 }
    const laborTotal = crew.reduce((s, c) => s + c.ratePerWeek * c.weeks, 0)
    const rows: (string | number)[][] = [
      ['VFX Crew & Overhead'],
      ['Project', crewScenario.project.name],
      ['Scenario', crewScenario.name],
      ['Generated', new Date().toLocaleDateString('en-GB')],
      [],
      ['PRODUCTION SCHEDULE', 'Weeks'],
      ['Prep', cal.prepWeeks], ['Shoot', cal.shootWeeks], ['Post', cal.postWeeks],
      ['Total', cal.prepWeeks + cal.shootWeeks + cal.postWeeks],
      [],
      ['CREW ROSTER', 'Phase', 'Rate/Week (USD)', 'Weeks', 'Total (USD)'],
      ...crew.map(c => [c.role, c.phase, c.ratePerWeek, c.weeks, c.ratePerWeek * c.weeks]),
      [],
      ['Labor Total', '', '', '', laborTotal],
      [],
      ['OVERHEAD RATES', 'Percentage', 'Amount (USD)'],
      ['Fringes', `${ov.fringePct}%`, laborTotal * ov.fringePct / 100],
      ['Kit Rentals', `${ov.kitPct}%`, laborTotal * ov.kitPct / 100],
      ['Travel & Living', `${ov.travelPct}%`, laborTotal * ov.travelPct / 100],
      ['VFX Misc', `${ov.miscPct}%`, laborTotal * ov.miscPct / 100],
    ]
    downloadCsv(`${crewScenario.project.name.replace(/\s+/g, '-')}-crew-overhead.csv`, rows)
  }

  async function exportScriptCsv() {
    if (!ballparkScenario) return
    const scripts = await fetch(`/api/projects/${id}/scripts`).then(r => r.json())
    const allScenes = scripts.flatMap((s: { scenes: unknown[] }) => s.scenes) as {
      sceneNumber: string; intExt: string; location: string; timeOfDay: string
      isVfxScene: boolean; bucket: string | null; vfxSummary: string | null; description: string
    }[]
    allScenes.sort((a, b) => {
      const parse = (s: string): [number, string] => { const m = s.match(/^(\d+)(.*)$/); return m ? [parseInt(m[1], 10), m[2].toLowerCase()] : [0, s.toLowerCase()] }
      const [an, as_] = parse(a.sceneNumber); const [bn, bs] = parse(b.sceneNumber)
      return an !== bn ? an - bn : as_.localeCompare(bs)
    })
    const rows: (string | number)[][] = [
      ['Script Breakdown'],
      ['Project', ballparkScenario.project.name],
      ['Generated', new Date().toLocaleDateString('en-GB')],
      [],
      ['Scene #', 'INT/EXT', 'Location', 'Time of Day', 'VFX', 'Bucket', 'VFX Summary / Description'],
      ...allScenes.map(sc => [
        sc.sceneNumber, sc.intExt, sc.location, sc.timeOfDay,
        sc.isVfxScene ? 'VFX' : '', sc.bucket ?? '',
        sc.isVfxScene && sc.vfxSummary ? sc.vfxSummary : sc.description.slice(0, 120),
      ]),
    ]
    downloadCsv(`${ballparkScenario.project.name.replace(/\s+/g, '-')}-script-breakdown.csv`, rows)
  }

  const seriesDataForBallpark = isSeries && ballparkId ? seriesDataMap[ballparkId] : null
  const activeBudget: BudgetResult | null = ballparkScenario && crewScenario
    ? isSeries && seriesDataForBallpark
      ? calcSeriesBudget(ballparkScenario, crewScenario, seriesDataForBallpark, taxRate)
      : calcBudget(ballparkScenario, crewScenario, shotCountsMap[ballparkId ?? ''] ?? {}, taxRate)
    : null

  const seriesDataForCmp = isSeries && cmpBallparkId ? seriesDataMap[cmpBallparkId] : null
  const compareBudget: BudgetResult | null = showCompare && cmpBallpark && cmpCrew
    ? isSeries && seriesDataForCmp
      ? calcSeriesBudget(cmpBallpark, cmpCrew, seriesDataForCmp, taxRate)
      : calcBudget(cmpBallpark, cmpCrew, shotCountsMap[cmpBallparkId ?? ''] ?? {}, taxRate)
    : null

  const breakdownRows = [
    { label: 'Shot Spend', key: 'shotSpend' as const },
    { label: 'Assets Estimate', key: 'assetSpend' as const },
    { label: 'Base Labor', key: 'laborTotal' as const },
    { label: 'Additional Overhead', key: 'additionalOverhead' as const },
    { label: 'Fringes', key: 'fringes' as const },
    { label: 'Gross Total', key: 'grossTotal' as const },
    { label: 'Tax Incentive Saving', key: 'taxSaving' as const },
    { label: 'Net Total', key: 'netTotal' as const },
  ]

  const chartData = ballparkScenario
    ? (() => {
        const counts = shotCountsMap[ballparkId ?? ''] ?? {}
        const totalVfxSc = Object.values(counts).reduce((s, n) => s + n, 0)
        return BUCKETS.map(b => {
          const alloc = ballparkScenario.bucketAllocations.find(a => a.bucket === b.id)
          const sceneCount = counts[b.id] ?? 0
          const pct = totalVfxSc > 0 ? sceneCount / totalVfxSc : 0
          const estimatedShots = Math.round(pct * ballparkScenario.project.totalShots)
          return { name: (alloc?.label || b.label).split('/')[0].trim(), value: estimatedShots * (alloc?.unitCost ?? 0), color: b.color }
        }).filter(d => d.value > 0)
      })()
    : []

  const ASSET_TYPE_COLORS: Record<string, string> = {
    CG_CHARACTER: '#ef4444',
    CG_VEHICLE:   '#f97316',
    CG_PROP:      '#eab308',
    CG_ENVIRONMENT: '#22c55e',
    DIGITAL_DOUBLE: '#3b82f6',
    MATTE_PAINTING: '#8b5cf6',
    CREATURE:     '#ec4899',
    FX:           '#06b6d4',
    OTHER:        '#737598',
  }

  const assetCountData = Object.entries(
    assets.reduce((acc, a) => {
      const key = a.assetType ?? 'OTHER'
      acc[key] = (acc[key] ?? 0) + 1
      return acc
    }, {} as Record<string, number>)
  ).map(([typeId, count]) => {
    const known = ASSET_TYPES.find(t => t.id === typeId)
    return {
      name: known?.label ?? typeId.replace(/_/g, ' '),
      value: count,
      color: ASSET_TYPE_COLORS[typeId] ?? '#737598',
    }
  }).sort((a, b) => b.value - a.value)

  const shotCountData = ballparkScenario
    ? (() => {
        const counts = shotCountsMap[ballparkId ?? ''] ?? {}
        const totalVfxSc = Object.values(counts).reduce((s, n) => s + n, 0)
        return BUCKETS.map(b => {
          const alloc = ballparkScenario.bucketAllocations.find(a => a.bucket === b.id)
          const sceneCount = counts[b.id] ?? 0
          const pct = totalVfxSc > 0 ? sceneCount / totalVfxSc : 0
          const estimatedShots = Math.round(pct * ballparkScenario.project.totalShots)
          return { name: (alloc?.label || b.label).split('/')[0].trim(), value: estimatedShots, color: b.color }
        }).filter(d => d.value > 0)
      })()
    : []

  const compareChartData = activeBudget && compareBudget
    ? [
        { name: 'Primary', gross: activeBudget.grossTotal, net: activeBudget.netTotal },
        { name: 'Compare', gross: compareBudget.grossTotal, net: compareBudget.netTotal },
      ]
    : null

  const projectName = ballparkScenario?.project.name ?? scenarios[0]?.project.name ?? ''
  const totalShotsDisplay = isSeries && seriesDataForBallpark
    ? seriesDataForBallpark.episodes.reduce((s, e) => s + e.effectiveShots, 0)
    : ballparkScenario?.project.totalShots ?? 0

  if (loading) return <div className="p-8 text-base" style={{ color: 'var(--color-muted)' }}>Loading...</div>

  return (
    <div className="flex h-full" onClick={() => showCsvMenu && setShowCsvMenu(false)}>

      {/* ── Left panel ────────────────────────────────────────────────────── */}
      <div className="w-52 border-r shrink-0 flex flex-col overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
        <div className="p-3 flex-1">

          <p className="font-bold uppercase tracking-widest mb-1.5 mt-1" style={{ color: 'var(--color-accent)', fontSize: '11px' }}>// ballpark</p>
          {scenarios.map(s => (
            <ScenRow key={s.id} s={s} active={ballparkId === s.id} color="teal" onClick={() => setBallparkId(s.id)} />
          ))}

          <div className="my-3" style={{ borderTop: '1px solid var(--color-border-muted)' }} />

          <p className="font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--color-cta)', fontSize: '11px' }}>// crew & overhead</p>
          {scenarios.map(s => (
            <ScenRow key={s.id} s={s} active={crewId === s.id} color="purple" onClick={() => setCrewId(s.id)} />
          ))}

          {scenarios.length > 1 && (
            <>
              <div className="my-3" style={{ borderTop: '1px solid var(--color-border-muted)' }} />
              <button
                onClick={toggleCompare}
                className="font-bold uppercase tracking-widest w-full text-left mb-1.5 transition-colors"
                style={{ color: showCompare ? 'var(--color-info)' : 'var(--color-muted)', fontSize: '11px' }}
              >
                {showCompare ? '// compare ▾' : '// + compare'}
              </button>

              {showCompare && (
                <>
                  <p className="uppercase tracking-widest mb-1 mt-2" style={{ color: 'var(--color-muted)', fontSize: '11px' }}>ballpark</p>
                  {scenarios.map(s => (
                    <ScenRow key={s.id} s={s} active={cmpBallparkId === s.id} color="blue" onClick={() => setCmpBallparkId(s.id)} />
                  ))}
                  <p className="uppercase tracking-widest mb-1 mt-2" style={{ color: 'var(--color-muted)', fontSize: '11px' }}>crew & overhead</p>
                  {scenarios.map(s => (
                    <ScenRow key={s.id} s={s} active={cmpCrewId === s.id} color="blue" onClick={() => setCmpCrewId(s.id)} />
                  ))}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Main content ──────────────────────────────────────────────────── */}
      {!ballparkScenario || !crewScenario ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-base" style={{ color: 'var(--color-muted)' }}>Create a scenario in the Ballpark tab to see the summary.</p>
        </div>
      ) : (
        <div ref={contentRef} className="flex-1 overflow-y-auto p-6">

          {/* Header */}
          <div className="flex items-start justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold" style={{ color: 'var(--color-foreground)' }}>{projectName}</h2>
              <p className="text-xs mt-0.5 font-mono" style={{ color: 'var(--color-muted)' }}>
                <span style={{ color: 'var(--color-accent)' }}>{ballparkScenario.name}</span>
                {crewId !== ballparkId && (
                  <> <span style={{ color: 'var(--color-border)' }}>+</span> <span style={{ color: 'var(--color-cta)' }}>{crewScenario.name}</span></>
                )}
                {isSeries && (
                  <span style={{ color: 'var(--color-muted)' }}> — {ballparkScenario.project.numEpisodes} episodes</span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-sm" style={{ color: 'var(--color-muted)' }}>Tax %</span>
                <Input type="number" min={0} max={100} step={0.5} value={taxRate} onChange={e => setTaxRate(parseFloat(e.target.value) || 0)} className="w-16 text-sm" />
                <Button size="sm" variant="secondary" disabled={saving} onClick={saveTax}>Apply</Button>
              </div>
              <Button size="sm" variant="secondary" disabled={exporting} onClick={exportPdf}>
                {exporting ? 'Exporting…' : '↓ PDF'}
              </Button>
              <div className="relative" onClick={e => e.stopPropagation()}>
                <Button size="sm" variant="ghost" onClick={() => setShowCsvMenu(v => !v)}>↓ CSV ▾</Button>
                {showCsvMenu && (
                  <div
                    className="absolute right-0 top-full mt-1 z-30 py-1 rounded"
                    style={{ backgroundColor: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', minWidth: '160px', boxShadow: '0 4px 16px rgba(0,0,0,0.4)' }}
                  >
                    {[
                      { label: 'Budget Summary', fn: () => { exportSummaryCsv(); setShowCsvMenu(false) } },
                      { label: 'Crew & Overhead', fn: () => { exportCrewCsv(); setShowCsvMenu(false) } },
                      { label: 'Script Breakdown', fn: () => { exportScriptCsv(); setShowCsvMenu(false) } },
                    ].map(item => (
                      <button
                        key={item.label}
                        onClick={item.fn}
                        className="w-full text-left px-3 py-2 text-sm transition-colors"
                        style={{ color: 'var(--color-foreground)' }}
                        onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'rgba(93,211,211,0.08)')}
                        onMouseLeave={e => (e.currentTarget.style.backgroundColor = '')}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Hero numbers */}
          {activeBudget && (
            <div className="grid grid-cols-4 gap-4 mb-6">
              {[
                { label: 'Gross Budget', value: formatCurrency(activeBudget.grossTotal), highlight: true },
                { label: 'Net (Post-Tax)', value: formatCurrency(activeBudget.netTotal), highlight: false },
                { label: 'Avg Cost / Shot', value: formatCurrency(activeBudget.avgPerShot), highlight: false },
                { label: 'Tax Saving', value: formatCurrency(activeBudget.taxSaving), highlight: false },
              ].map(s => (
                <div key={s.label} className="rounded-lg border p-4" style={{ borderColor: s.highlight ? 'var(--color-accent)' : 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
                  <p className="text-2xl font-bold" style={{ color: s.highlight ? 'var(--color-accent)' : 'var(--color-foreground)' }}>{s.value}</p>
                  <p className="text-sm mt-1" style={{ color: 'var(--color-muted)' }}>{s.label}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-6 mb-6">
            {/* Breakdown table */}
            <div className="rounded-lg border" style={{ borderColor: 'var(--color-border)' }}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                    <th className="px-4 py-2.5 text-left font-medium" style={{ color: 'var(--color-muted)' }}>Line Item</th>
                    <th className="px-4 py-2.5 text-right font-medium" style={{ color: 'var(--color-accent)' }}>Primary</th>
                    {compareBudget && <th className="px-4 py-2.5 text-right font-medium" style={{ color: 'var(--color-info)' }}>Compare</th>}
                    {compareBudget && <th className="px-4 py-2.5 text-right font-medium" style={{ color: 'var(--color-muted)' }}>Delta</th>}
                  </tr>
                </thead>
                <tbody>
                  {breakdownRows.map(row => {
                    const aVal = activeBudget ? activeBudget[row.key] : 0
                    const cVal = compareBudget ? compareBudget[row.key] : null
                    const delta = cVal !== null ? cVal - aVal : null
                    const isTotal = row.key === 'grossTotal' || row.key === 'netTotal'
                    return (
                      <tr key={row.key} className="border-b hover:bg-[#2e2f45]"
                        style={{ borderColor: 'var(--color-border-muted)', fontWeight: isTotal ? 600 : 400 }}>
                        <td className="px-4 py-2.5" style={{ color: isTotal ? 'var(--color-foreground)' : 'var(--color-muted)' }}>{row.label}</td>
                        <td className="px-4 py-2.5 text-right" style={{ color: row.key === 'taxSaving' ? 'var(--color-success)' : 'var(--color-foreground)' }}>
                          {formatCurrency(aVal)}
                        </td>
                        {cVal !== null && (
                          <td className="px-4 py-2.5 text-right" style={{ color: 'var(--color-foreground)' }}>{formatCurrency(cVal)}</td>
                        )}
                        {delta !== null && (
                          <td className="px-4 py-2.5 text-right" style={{ color: delta > 0 ? 'var(--color-danger)' : delta < 0 ? 'var(--color-success)' : 'var(--color-muted)' }}>
                            {delta > 0 ? '+' : ''}{formatCurrency(delta)}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Charts */}
            <div className="flex flex-col gap-4">
              {chartData.length > 0 && (
                <div className="rounded-lg border p-4 flex flex-col flex-1" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
                  <p className="text-sm font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--color-muted)' }}>Complexity Mix — Shot Spend</p>
                  <div className="flex-1 min-h-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={chartData} cx="50%" cy="50%" innerRadius={55} outerRadius={90} dataKey="value" paddingAngle={2}>
                          {chartData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                        </Pie>
                        <Tooltip formatter={v => formatCurrency(Number(v))}
                          contentStyle={{ backgroundColor: '#2e2f45', border: '1px solid #383951', borderRadius: 6, fontSize: 13 }}
                          labelStyle={{ color: '#f5f7ff' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                    {chartData.map(d => (
                      <div key={d.name} className="flex items-center gap-1 text-sm">
                        <span className="w-2 h-2 rounded-full inline-block shrink-0" style={{ backgroundColor: d.color }} />
                        <span style={{ color: 'var(--color-muted)' }}>{d.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {compareChartData && (
                <div className="rounded-lg border p-4" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
                  <p className="text-sm font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--color-muted)' }}>Scenario Comparison</p>
                  <div style={{ height: 140 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={compareChartData} margin={{ left: 0, right: 0 }}>
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#737598' }} />
                        <YAxis tick={{ fontSize: 12, fill: '#737598' }} tickFormatter={v => `$${(v / 1000000).toFixed(1)}m`} />
                        <Tooltip formatter={v => formatCurrency(Number(v))}
                          contentStyle={{ backgroundColor: '#2e2f45', border: '1px solid #383951', borderRadius: 6, fontSize: 13 }}
                          labelStyle={{ color: '#f5f7ff' }} />
                        <Bar dataKey="gross" name="Gross" fill="#5dd3d3" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="net" name="Net" fill="#8080c8" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Shot spend bar + Asset count pie */}
          {chartData.length > 0 && ballparkScenario && (
            <div className="grid grid-cols-2 gap-6 mb-6">
              {/* Shot Spend by Type — bar */}
              <div className="rounded-lg border p-4" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
                <p className="text-sm font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--color-muted)' }}>Shot Spend by Type</p>
                <div style={{ height: 200 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ left: 10, right: 8, top: 4, bottom: 48 }}>
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#737598' }} angle={-30} textAnchor="end" interval={0} />
                      <YAxis tick={{ fontSize: 11, fill: '#737598' }} tickFormatter={v => `$${(v / 1_000_000).toFixed(1)}m`} width={52} />
                      <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} formatter={v => formatCurrency(Number(v))} contentStyle={{ backgroundColor: '#2e2f45', border: '1px solid #383951', borderRadius: 6, fontSize: 13 }} labelStyle={{ color: '#f5f7ff' }} />
                      <Bar dataKey="value" name="Shot Spend" radius={[3, 3, 0, 0]}>
                        {chartData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Asset Count by Type — pie */}
              <div className="rounded-lg border p-4" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
                <p className="text-sm font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--color-muted)' }}>Asset Count by Type</p>
                {assetCountData.length > 0 ? (
                  <>
                    <div style={{ height: 160 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={assetCountData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" paddingAngle={2}>
                            {assetCountData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                          </Pie>
                          <Tooltip
                            formatter={(v, name) => [`${Number(v)} asset${Number(v) !== 1 ? 's' : ''}`, name]}
                            contentStyle={{ backgroundColor: '#2e2f45', border: '1px solid #383951', borderRadius: 6, fontSize: 13 }}
                            labelStyle={{ color: '#f5f7ff' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-3">
                      <table className="text-sm">
                        <tbody>
                          {assetCountData.map(d => (
                            <tr key={d.name}>
                              <td className="py-0.5 pr-2 w-5">
                                <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: d.color }} />
                              </td>
                              <td className="py-0.5 pr-2 uppercase tracking-wide whitespace-nowrap" style={{ color: 'var(--color-muted)' }}>{d.name}:</td>
                              <td className="py-0.5 font-mono tabular-nums" style={{ color: 'var(--color-foreground)' }}>{d.value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="text-sm mt-6 text-center" style={{ color: 'var(--color-border)' }}>No assets added yet</p>
                )}
              </div>
            </div>
          )}

          {/* Executive one-sheet */}
          <div className="rounded-lg border p-4" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
            <p className="text-sm font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--color-muted)' }}>Executive One-Sheet</p>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="font-semibold mb-2" style={{ color: 'var(--color-foreground)' }}>{projectName}</p>
                <div className="space-y-1">
                  <p><span style={{ color: 'var(--color-muted)' }}>Gross Budget: </span><strong style={{ color: 'var(--color-foreground)' }}>{formatCurrency(activeBudget?.grossTotal ?? 0)}</strong></p>
                  <p><span style={{ color: 'var(--color-muted)' }}>Net Budget: </span><strong style={{ color: 'var(--color-accent)' }}>{formatCurrency(activeBudget?.netTotal ?? 0)}</strong></p>
                  <p className="flex items-baseline gap-1">
                    <span style={{ color: 'var(--color-muted)' }}>Total Shots: </span>
                    {shotsEditing ? (
                      <input
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        className="bg-transparent font-bold focus:outline-none border-b w-20 text-sm"
                        style={{ color: 'var(--color-foreground)', borderColor: 'var(--color-accent)' }}
                        value={shotsInput}
                        onChange={e => setShotsInput(e.target.value.replace(/[^0-9]/g, ''))}
                        onFocus={e => e.target.select()}
                        onBlur={() => {
                          const raw = parseInt(shotsInput, 10)
                          if (!isNaN(raw) && raw > 0) saveShots(raw)
                          else setShotsEditing(false)
                        }}
                        onKeyDown={e => {
                          if (e.key === 'Enter') { const raw = parseInt(shotsInput, 10); if (!isNaN(raw) && raw > 0) saveShots(raw); else setShotsEditing(false) }
                          if (e.key === 'Escape') setShotsEditing(false)
                        }}
                      />
                    ) : (
                      <strong
                        className="cursor-pointer group/shots"
                        style={{ color: shotsSaving ? 'var(--color-muted)' : 'var(--color-foreground)' }}
                        onClick={() => { setShotsInput(totalShotsDisplay.toString()); setShotsEditing(true) }}
                        title="Click to edit"
                      >
                        {totalShotsDisplay.toLocaleString()}
                        <span className="opacity-0 group-hover/shots:opacity-50 transition-opacity ml-1 font-normal" style={{ fontSize: '11px' }}>✎</span>
                      </strong>
                    )}
                  </p>
                  {isSeries && (
                    <p><span style={{ color: 'var(--color-muted)' }}>Episodes: </span><strong style={{ color: 'var(--color-foreground)' }}>{ballparkScenario.project.numEpisodes}</strong></p>
                  )}
                  <p><span style={{ color: 'var(--color-muted)' }}>Avg Cost/Shot: </span><strong style={{ color: 'var(--color-foreground)' }}>{formatCurrency(activeBudget?.avgPerShot ?? 0)}</strong></p>
                  {taxRate > 0 && <p><span style={{ color: 'var(--color-muted)' }}>Tax Incentive: </span><strong style={{ color: 'var(--color-success)' }}>{taxRate}% saving</strong></p>}
                </div>
              </div>
              <div>
                <p className="font-semibold mb-2" style={{ color: 'var(--color-foreground)' }}>Complexity Distribution</p>
                <div className="space-y-1">
                  {ballparkScenario.bucketAllocations
                    .map(a => {
                      const b = BUCKETS.find(bk => bk.id === a.bucket)
                      const counts = shotCountsMap[ballparkId ?? ''] ?? {}
                      const totalVfxSc = Object.values(counts).reduce((s, n) => s + n, 0)
                      const sceneCount = counts[a.bucket] ?? 0
                      const pct = totalVfxSc > 0 ? sceneCount / totalVfxSc : 0
                      const estimatedShots = Math.round(pct * ballparkScenario.project.totalShots)
                      if (estimatedShots === 0) return null
                      return (
                        <p key={a.bucket}>
                          <span className="w-2 h-2 rounded-full inline-block mr-1.5" style={{ backgroundColor: b?.color }} />
                          <span style={{ color: 'var(--color-muted)' }}>{a.label || b?.label}: </span>
                          <strong style={{ color: 'var(--color-foreground)' }}>{estimatedShots.toLocaleString('en-US')} shots</strong>
                          <span style={{ color: 'var(--color-muted)' }}> @ {formatCurrency(a.unitCost)}/shot</span>
                        </p>
                      )
                    })}
                </div>
              </div>
            </div>
          </div>

          {/* Episode Breakdown — Series only */}
          {isSeries && activeBudget?.episodeBreakdown && activeBudget.episodeBreakdown.length > 0 && (
            <div className="rounded-lg border mt-6" style={{ borderColor: 'var(--color-border)' }}>
              <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
                <p className="text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--color-muted)' }}>
                  // episode breakdown
                </p>
                <p className="font-mono text-xs" style={{ color: 'var(--color-muted)' }}>
                  overhead shared — shown separately below
                </p>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                    <th className="px-4 py-2.5 text-left font-mono font-medium text-xs uppercase tracking-wider" style={{ color: 'var(--color-muted)' }}>Episode</th>
                    <th className="px-4 py-2.5 text-right font-mono font-medium text-xs uppercase tracking-wider" style={{ color: 'var(--color-muted)' }}>Shots</th>
                    <th className="px-4 py-2.5 text-right font-mono font-medium text-xs uppercase tracking-wider" style={{ color: 'var(--color-muted)' }}>Shot Spend</th>
                    <th className="px-4 py-2.5 text-right font-mono font-medium text-xs uppercase tracking-wider" style={{ color: 'var(--color-muted)' }}>Assets</th>
                    <th className="px-4 py-2.5 text-right font-mono font-medium text-xs uppercase tracking-wider" style={{ color: 'var(--color-accent)' }}>Episode Total</th>
                  </tr>
                </thead>
                <tbody>
                  {activeBudget.episodeBreakdown.map((ep) => {
                    const epData = seriesDataForBallpark?.episodes.find(e => e.episode === ep.episode)
                    const isEstimated = epData?.isEstimated ?? false
                    return (
                      <tr key={ep.episode} className="border-b hover:bg-[#2e2f45]" style={{ borderColor: 'var(--color-border-muted)' }}>
                        <td className="px-4 py-2.5 font-mono" style={{ color: 'var(--color-foreground)' }}>
                          EP {String(ep.episode).padStart(2, '0')}
                          {isEstimated && (
                            <span className="ml-2 font-mono text-[10px] px-1 py-0.5 rounded" style={{ color: 'var(--color-warning)', backgroundColor: 'rgba(245,160,40,0.12)', border: '1px solid rgba(245,160,40,0.25)' }}>
                              est
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono" style={{ color: 'var(--color-muted)' }}>
                          {ep.shots.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right" style={{ color: 'var(--color-foreground)' }}>
                          {formatCurrency(ep.shotSpend)}
                        </td>
                        <td className="px-4 py-2.5 text-right" style={{ color: 'var(--color-foreground)' }}>
                          {formatCurrency(ep.assetSpend)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold" style={{ color: 'var(--color-accent)' }}>
                          {formatCurrency(ep.total)}
                        </td>
                      </tr>
                    )
                  })}

                  {/* Shot spend subtotal */}
                  <tr className="border-b" style={{ borderColor: 'var(--color-border-muted)', backgroundColor: 'rgba(93,211,211,0.03)' }}>
                    <td className="px-4 py-2.5 font-semibold text-xs uppercase tracking-wider" style={{ color: 'var(--color-muted)' }} colSpan={2}>
                      Shot + Assets Subtotal
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold" style={{ color: 'var(--color-foreground)' }}>
                      {formatCurrency(activeBudget.shotSpend)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold" style={{ color: 'var(--color-foreground)' }}>
                      {formatCurrency(activeBudget.assetSpend)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold" style={{ color: 'var(--color-foreground)' }}>
                      {formatCurrency(activeBudget.shotSpend + activeBudget.assetSpend)}
                    </td>
                  </tr>

                  {/* Shared overhead */}
                  <tr className="border-b" style={{ borderColor: 'var(--color-border-muted)', backgroundColor: 'rgba(126,95,176,0.05)' }}>
                    <td className="px-4 py-2.5 text-xs" style={{ color: 'var(--color-cta)' }} colSpan={4}>
                      Crew & Overhead (shared across series)
                    </td>
                    <td className="px-4 py-2.5 text-right" style={{ color: 'var(--color-cta)' }}>
                      {formatCurrency(activeBudget.laborTotal + activeBudget.fringes + activeBudget.additionalOverhead)}
                    </td>
                  </tr>

                  {/* Tax saving */}
                  {activeBudget.taxSaving > 0 && (
                    <tr className="border-b" style={{ borderColor: 'var(--color-border-muted)' }}>
                      <td className="px-4 py-2.5 text-xs" style={{ color: 'var(--color-success)' }} colSpan={4}>
                        Tax Incentive Saving ({taxRate}%)
                      </td>
                      <td className="px-4 py-2.5 text-right" style={{ color: 'var(--color-success)' }}>
                        −{formatCurrency(activeBudget.taxSaving)}
                      </td>
                    </tr>
                  )}

                  {/* Net total */}
                  <tr style={{ backgroundColor: 'rgba(93,211,211,0.06)' }}>
                    <td className="px-4 py-3 font-bold text-sm" style={{ color: 'var(--color-foreground)' }} colSpan={4}>
                      Series Net Total
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-base" style={{ color: 'var(--color-accent)' }}>
                      {formatCurrency(activeBudget.netTotal)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
