import { BUCKETS, DEFAULT_COST_PROFILES, type BucketId } from './constants'
import { differenceInWeeks } from 'date-fns'

export interface BucketAllocationInput {
  bucket: BucketId
  percentage: number
  unitCost: number
}

export interface BallparkResult {
  totalShotCost: number
  byBucket: Record<BucketId, { shots: number; unitCost: number; total: number }>
}

export function calculateBallpark(
  totalShots: number,
  allocations: BucketAllocationInput[]
): BallparkResult {
  const byBucket = {} as BallparkResult['byBucket']
  let totalShotCost = 0

  for (const alloc of allocations) {
    const shots = Math.round(totalShots * (alloc.percentage / 100))
    const total = shots * alloc.unitCost
    byBucket[alloc.bucket] = { shots, unitCost: alloc.unitCost, total }
    totalShotCost += total
  }

  return { totalShotCost, byBucket }
}

export interface CrewRosterInput {
  role: string
  ratePerWeek: number
  phase: string
  weeks: number
}

export interface CalendarInput {
  prepStart: Date | null
  shootStart: Date | null
  postStart: Date | null
  deliveryDate: Date | null
}

export function derivePhaseWeeks(calendar: CalendarInput) {
  const weeks = { prep: 0, shoot: 0, post: 0 }

  if (calendar.prepStart && calendar.shootStart) {
    weeks.prep = Math.max(0, differenceInWeeks(calendar.shootStart, calendar.prepStart))
  }
  if (calendar.shootStart && calendar.postStart) {
    weeks.shoot = Math.max(0, differenceInWeeks(calendar.postStart, calendar.shootStart))
  }
  if (calendar.postStart && calendar.deliveryDate) {
    weeks.post = Math.max(0, differenceInWeeks(calendar.deliveryDate, calendar.postStart))
  }

  return weeks
}

export interface OverheadInput {
  fringePct: number
  kitPct: number
  travelPct: number
  miscPct: number
}

export interface BudgetSummary {
  shotSpend: number
  laborTotal: number
  fringes: number
  kit: number
  travel: number
  misc: number
  subtotal: number
  taxSaving: number
  grossTotal: number
  netTotal: number
  avgCostPerShot: number
}

export function calculateFullBudget(
  totalShots: number,
  allocations: BucketAllocationInput[],
  crew: CrewRosterInput[],
  overhead: OverheadInput,
  taxRatePct: number
): BudgetSummary {
  const { totalShotCost } = calculateBallpark(totalShots, allocations)

  const laborTotal = crew.reduce((sum, c) => sum + c.ratePerWeek * c.weeks, 0)
  const fringes = laborTotal * (overhead.fringePct / 100)
  const kit = laborTotal * (overhead.kitPct / 100)
  const travel = laborTotal * (overhead.travelPct / 100)
  const misc = (laborTotal + totalShotCost) * (overhead.miscPct / 100)

  const subtotal = totalShotCost + laborTotal + fringes + kit + travel + misc
  const taxSaving = subtotal * (taxRatePct / 100)
  const grossTotal = subtotal
  const netTotal = subtotal - taxSaving
  const avgCostPerShot = totalShots > 0 ? grossTotal / totalShots : 0

  return { shotSpend: totalShotCost, laborTotal, fringes, kit, travel, misc, subtotal, taxSaving, grossTotal, netTotal, avgCostPerShot }
}

export function getDefaultUnitCosts(region: string): Record<BucketId, number> {
  return DEFAULT_COST_PROFILES[region] ?? DEFAULT_COST_PROFILES.london
}
