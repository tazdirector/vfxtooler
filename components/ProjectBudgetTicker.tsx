'use client'
import { useCallback, useEffect, useState } from 'react'
import { formatCurrency } from '@/lib/utils'
import type { BucketId } from '@/lib/constants'

interface Alloc { bucket: BucketId; unitCost: number }
interface CrewMember { ratePerWeek: number; weeks: number }
interface Overhead { fringePct: number; kitPct: number; travelPct: number; miscPct: number }
interface TaxIncentive { ratePct: number }
interface Scenario {
  id: string
  assetPct: number
  bucketAllocations: Alloc[]
  crewRoster: CrewMember[]
  overheadConfig: Overhead | null
  additionalSpends: { amount: number }[]
  taxIncentives: TaxIncentive[]
  project: { totalShots: number; showType: string }
}
interface EpisodeData {
  effectiveShots: number
  shotCounts: Record<string, number>
}

function compute(scenario: Scenario, shotCounts: Record<string, number>): { gross: number; net: number } {
  const totalShots = scenario.project.totalShots
  const totalVfxScenes = Object.values(shotCounts).reduce((s, n) => s + n, 0)
  const shotSpend = scenario.bucketAllocations.reduce((sum, a) => {
    const pct = totalVfxScenes > 0 ? (shotCounts[a.bucket] ?? 0) / totalVfxScenes : 0
    return sum + Math.round(pct * totalShots) * a.unitCost
  }, 0)
  const assetSpend = shotSpend * ((scenario.assetPct ?? 15) / 100)
  const laborTotal = scenario.crewRoster.reduce((s, c) => s + c.ratePerWeek * c.weeks, 0)
  const oh = scenario.overheadConfig ?? { fringePct: 12, kitPct: 3, travelPct: 5, miscPct: 2 }
  const fringes = laborTotal * (oh.fringePct / 100)
  const kit = laborTotal * (oh.kitPct / 100)
  const travel = laborTotal * (oh.travelPct / 100)
  const misc = laborTotal * (oh.miscPct / 100)
  const additionalTotal = (scenario.additionalSpends ?? []).reduce((s, r) => s + r.amount, 0)
  const gross = shotSpend + assetSpend + laborTotal + fringes + kit + travel + misc + additionalTotal
  const taxRate = scenario.taxIncentives.reduce((s, t) => s + t.ratePct, 0)
  const taxSaving = (shotSpend + assetSpend) * (taxRate / 100)
  return { gross, net: gross - taxSaving }
}

function computeSeries(scenario: Scenario, episodes: EpisodeData[]): { gross: number; net: number } {
  const shotSpend = episodes.reduce((sum, ep) => {
    const totalVfx = Object.values(ep.shotCounts).reduce((s, n) => s + n, 0)
    if (totalVfx === 0) return sum
    return sum + scenario.bucketAllocations.reduce((s, a) => {
      const pct = (ep.shotCounts[a.bucket] ?? 0) / totalVfx
      return s + Math.round(pct * ep.effectiveShots) * a.unitCost
    }, 0)
  }, 0)
  const assetSpend = shotSpend * ((scenario.assetPct ?? 15) / 100)
  const laborTotal = scenario.crewRoster.reduce((s, c) => s + c.ratePerWeek * c.weeks, 0)
  const oh = scenario.overheadConfig ?? { fringePct: 12, kitPct: 3, travelPct: 5, miscPct: 2 }
  const fringes = laborTotal * (oh.fringePct / 100)
  const kit = laborTotal * (oh.kitPct / 100)
  const travel = laborTotal * (oh.travelPct / 100)
  const misc = laborTotal * (oh.miscPct / 100)
  const additionalTotal = (scenario.additionalSpends ?? []).reduce((s, r) => s + r.amount, 0)
  const gross = shotSpend + assetSpend + laborTotal + fringes + kit + travel + misc + additionalTotal
  const taxRate = scenario.taxIncentives.reduce((s, t) => s + t.ratePct, 0)
  const taxSaving = (shotSpend + assetSpend) * (taxRate / 100)
  return { gross, net: gross - taxSaving }
}

export function ProjectBudgetTicker({ projectId }: { projectId: string }) {
  const [totals, setTotals] = useState<{ gross: number; net: number } | null>(null)

  const refresh = useCallback(async () => {
    try {
      const list: { id: string }[] = await fetch(`/api/projects/${projectId}/scenarios`).then(r => r.json())
      if (!list.length) return
      const sid = list[0].id
      const [scenario, buckets]: [Scenario, { shotCounts?: Record<string, number> }] = await Promise.all([
        fetch(`/api/scenarios/${sid}`).then(r => r.json()),
        fetch(`/api/scenarios/${sid}/buckets`).then(r => r.ok ? r.json() : {}),
      ])
      const isSeries = scenario.project.showType === 'Series' || scenario.project.showType === 'Mini-Series'
      if (isSeries) {
        const seriesData = await fetch(`/api/scenarios/${sid}/series`).then(r => r.ok ? r.json() : null)
        if (seriesData?.episodes) setTotals(computeSeries(scenario, seriesData.episodes))
      } else {
        setTotals(compute(scenario, buckets.shotCounts ?? {}))
      }
    } catch { /* silent */ }
  }, [projectId])

  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 30_000)
    return () => clearInterval(timer)
  }, [refresh])

  if (!totals) return null

  return (
    <div className="flex items-center gap-4 font-mono">
      <div className="h-3.5 w-px" style={{ backgroundColor: 'var(--color-border)' }} />
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] uppercase tracking-widest" style={{ color: 'var(--color-muted)' }}>Gross</span>
        <span className="text-[11px] font-semibold" style={{ color: 'var(--color-foreground)' }}>{formatCurrency(totals.gross)}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] uppercase tracking-widest" style={{ color: 'var(--color-muted)' }}>Net</span>
        <span className="text-[11px] font-semibold" style={{ color: 'var(--color-accent)' }}>{formatCurrency(totals.net)}</span>
      </div>
    </div>
  )
}
