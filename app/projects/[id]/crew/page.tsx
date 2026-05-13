'use client'
import { use, useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { TSHIRT_SIZES, PHASE_LABELS, ADDITIONAL_SPEND_DEFAULTS } from '@/lib/constants'
import { formatCurrency } from '@/lib/utils'

interface CrewMember {
  id?: string
  role: string
  ratePerWeek: number
  phase: string
  weeks: number
}

interface AdditionalSpendItem {
  id?: string
  label: string
  amount: number
}

interface Calendar {
  prepWeeks: number
  shootWeeks: number
  postWeeks: number
}

interface OverheadConfig {
  fringePct: number
  kitPct: number
  travelPct: number
  miscPct: number
}

interface Scenario {
  id: string
  name: string
}

type SaveStatus = 'idle' | 'saving' | 'saved'

function effectiveWeeks(phase: string, cal: Calendar): number {
  if (phase === 'prep') return cal.prepWeeks
  if (phase === 'shoot') return cal.shootWeeks
  if (phase === 'post') return cal.postWeeks
  return cal.prepWeeks + cal.shootWeeks + cal.postWeeks
}

// Module-level: survives component remounts so the next mount can await a pending save
let inflightSave: Promise<void> | null = null

export default function CrewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [scenarios, setScenarios] = useState<Scenario[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [crew, setCrew] = useState<CrewMember[]>([])
  const [calendar, setCalendar] = useState<Calendar>({ prepWeeks: 0, shootWeeks: 0, postWeeks: 0 })
  const [overhead, setOverhead] = useState<OverheadConfig>({ fringePct: 12, kitPct: 3, travelPct: 5, miscPct: 2 })
  const [additionalSpend, setAdditionalSpend] = useState<AdditionalSpendItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')

  const activeIdRef = useRef<string | null>(null)
  const pendingCrew = useRef<CrewMember[]>([])
  const pendingCalendar = useRef<Calendar>({ prepWeeks: 0, shootWeeks: 0, postWeeks: 0 })
  const pendingOverhead = useRef<OverheadConfig>({ fringePct: 12, kitPct: 3, travelPct: 5, miscPct: 2 })
  const pendingAdditional = useRef<AdditionalSpendItem[]>([])
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isDirty = useRef(false)
  const pendingAdditionalSave = useRef<Promise<void> | null>(null)

  function flushSave(sid: string) {
    inflightSave = Promise.all([
      fetch(`/api/scenarios/${sid}/crew`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pendingCrew.current),
      }),
      fetch(`/api/scenarios/${sid}/calendar`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pendingCalendar.current),
      }),
      fetch(`/api/scenarios/${sid}/overhead`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pendingOverhead.current),
      }),
    ]).then(() => { inflightSave = null })
  }

  // Save additional spend immediately and track the promise so loadScenario can await it
  function saveAdditionalNow(items: AdditionalSpendItem[]) {
    pendingAdditional.current = items
    const sid = activeIdRef.current
    if (!sid) return
    pendingAdditionalSave.current = fetch(`/api/scenarios/${sid}/additional-spend`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(items),
    }).then(() => { pendingAdditionalSave.current = null })
  }

  function scheduleAutoSave() {
    isDirty.current = true
    setSaveStatus('idle')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      isDirty.current = false
      const sid = activeIdRef.current
      if (!sid) return
      setSaveStatus('saving')
      await Promise.all([
        fetch(`/api/scenarios/${sid}/crew`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pendingCrew.current),
        }),
        fetch(`/api/scenarios/${sid}/calendar`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pendingCalendar.current),
        }),
        fetch(`/api/scenarios/${sid}/overhead`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pendingOverhead.current),
        }),
        fetch(`/api/scenarios/${sid}/additional-spend`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pendingAdditional.current),
        }),
      ])
      setSaveStatus('saved')
      setTimeout(() => setSaveStatus('idle'), 1500)
    }, 600)
  }

  // Flush any pending debounced save when navigating away
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      if (!isDirty.current) return
      const sid = activeIdRef.current
      if (sid) flushSave(sid)
    }
  }, [])

  const loadScenarios = useCallback(async () => {
    const res = await fetch(`/api/projects/${id}/scenarios`)
    if (!res.ok) { setLoading(false); return }
    const data: Scenario[] = await res.json()
    setScenarios(data)
    if (data.length > 0 && !activeIdRef.current) await loadScenario(data[0].id)
    setLoading(false)
  }, [id])

  const loadScenario = useCallback(async (sid: string) => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    // Flush pending save for the outgoing scenario before overwriting refs
    if (isDirty.current) {
      isDirty.current = false
      const outgoing = activeIdRef.current
      if (outgoing) flushSave(outgoing)
    }
    // Wait for any in-flight save before reading from DB
    if (pendingAdditionalSave.current) await pendingAdditionalSave.current
    if (inflightSave) await inflightSave
    activeIdRef.current = sid
    setActiveId(sid)
    const [crewData, calData, ovData, addlData] = await Promise.all([
      fetch(`/api/scenarios/${sid}/crew`).then(r => r.json()),
      fetch(`/api/scenarios/${sid}/calendar`).then(r => r.json()),
      fetch(`/api/scenarios/${sid}/overhead`).then(r => r.json()),
      fetch(`/api/scenarios/${sid}/additional-spend`).then(r => r.ok ? r.json() : []),
    ])
    const cal: Calendar = calData ?? { prepWeeks: 0, shootWeeks: 0, postWeeks: 0 }
    const c: CrewMember[] = (crewData ?? []).map((m: CrewMember) => ({
      ...m,
      weeks: effectiveWeeks(m.phase, cal),
    }))
    const ov: OverheadConfig = ovData ?? { fringePct: 12, kitPct: 3, travelPct: 5, miscPct: 2 }
    const addl: AdditionalSpendItem[] = addlData ?? []
    setCrew(c); setCalendar(cal); setOverhead(ov); setAdditionalSpend(addl)
    pendingCrew.current = c
    pendingCalendar.current = cal
    pendingOverhead.current = ov
    pendingAdditional.current = addl
  }, [])

  useEffect(() => { loadScenarios() }, [loadScenarios])

  function applyTshirt(size: keyof typeof TSHIRT_SIZES) {
    const template = TSHIRT_SIZES[size]
    const { prep, shoot, post } = template.weeks
    const total = prep + shoot + post
    const newCalendar: Calendar = { prepWeeks: prep, shootWeeks: shoot, postWeeks: post }
    const newCrew: CrewMember[] = template.crew.map((c) => ({
      role: c.role,
      ratePerWeek: c.ratePerWeek,
      phase: c.phase,
      weeks: c.phase === 'prep' ? prep : c.phase === 'shoot' ? shoot : c.phase === 'post' ? post : total,
    }))
    setCalendar(newCalendar)
    setCrew(newCrew)
    pendingCalendar.current = newCalendar
    pendingCrew.current = newCrew
    scheduleAutoSave()
  }

  function updateCalendar(key: keyof Calendar, value: number) {
    const next = { ...calendar, [key]: value }
    setCalendar(next)
    pendingCalendar.current = next
    const updatedCrew = crew.map(c => ({ ...c, weeks: effectiveWeeks(c.phase, next) }))
    setCrew(updatedCrew)
    pendingCrew.current = updatedCrew
    scheduleAutoSave()
  }

  function updateRow(i: number, field: keyof CrewMember, value: string | number) {
    const next = crew.map((c, idx) => {
      if (idx !== i) return c
      const updated = { ...c, [field]: value }
      if (field === 'phase') updated.weeks = effectiveWeeks(value as string, calendar)
      return updated
    })
    setCrew(next)
    pendingCrew.current = next
    scheduleAutoSave()
  }

  function addRow() {
    const next = [...crew, { role: 'New Role', ratePerWeek: 0, phase: 'all', weeks: effectiveWeeks('all', calendar) }]
    setCrew(next)
    pendingCrew.current = next
    scheduleAutoSave()
  }

  function removeRow(i: number) {
    const next = crew.filter((_, idx) => idx !== i)
    setCrew(next)
    pendingCrew.current = next
    scheduleAutoSave()
  }

  function updateOverhead(key: keyof OverheadConfig, value: number) {
    const next = { ...overhead, [key]: value }
    setOverhead(next)
    pendingOverhead.current = next
    scheduleAutoSave()
  }

  function updateAdditionalRow(i: number, field: 'label' | 'amount', value: string | number) {
    const next = additionalSpend.map((r, idx) => idx !== i ? r : { ...r, [field]: value })
    setAdditionalSpend(next)
    saveAdditionalNow(next)
  }

  function addAdditionalRow() {
    const next = [...additionalSpend, { label: 'New Item', amount: 0 }]
    setAdditionalSpend(next)
    saveAdditionalNow(next)
  }

  function removeAdditionalRow(i: number) {
    const next = additionalSpend.filter((_, idx) => idx !== i)
    setAdditionalSpend(next)
    saveAdditionalNow(next)
  }

  function populateAdditionalDefaults() {
    const next = ADDITIONAL_SPEND_DEFAULTS.map(d => ({ label: d.label, amount: d.amount }))
    setAdditionalSpend(next)
    saveAdditionalNow(next)
  }

  function phaseLabor(phase: 'prep' | 'shoot' | 'post'): number {
    const phaseWeeks = phase === 'prep' ? calendar.prepWeeks : phase === 'shoot' ? calendar.shootWeeks : calendar.postWeeks
    return crew.reduce((s, c) => {
      if (c.phase === phase || c.phase === 'all') return s + c.ratePerWeek * phaseWeeks
      return s
    }, 0)
  }

  const totalWeeks = calendar.prepWeeks + calendar.shootWeeks + calendar.postWeeks
  const laborTotal = crew.reduce((s, c) => s + c.ratePerWeek * c.weeks, 0)
  const fringes = laborTotal * (overhead.fringePct / 100)
  const kit = laborTotal * (overhead.kitPct / 100)
  const travel = laborTotal * (overhead.travelPct / 100)
  const misc = laborTotal * (overhead.miscPct / 100)
  const additionalTotal = additionalSpend.reduce((s, r) => s + r.amount, 0)
  const grandTotal = laborTotal + fringes + kit + travel + misc + additionalTotal

  if (loading) return <div className="p-8 text-base" style={{ color: 'var(--color-muted)' }}>Loading...</div>

  return (
    <div className="flex h-full">
      {/* Scenario list */}
      <div className="w-44 border-r shrink-0 p-3 overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
        <p className="text-sm font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--color-muted)' }}>Scenario</p>
        {scenarios.map((s) => (
          <div
            key={s.id}
            onClick={() => loadScenario(s.id)}
            className="rounded px-2 py-1.5 cursor-pointer mb-1 text-sm truncate"
            style={{
              color: activeId === s.id ? 'var(--color-accent)' : 'var(--color-muted)',
              backgroundColor: activeId === s.id ? 'rgba(93,211,211,0.1)' : undefined,
              border: activeId === s.id ? '1px solid rgba(93,211,211,0.3)' : '1px solid transparent',
            }}
          >{s.name}</div>
        ))}
        {scenarios.length === 0 && (
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>Create a scenario in the Ballpark tab first.</p>
        )}
      </div>

      {activeId ? (
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6">

            {/* Header */}
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold" style={{ color: 'var(--color-foreground)' }}>Crew & Overhead</h2>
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

            {/* Production Schedule */}
            <div className="rounded-lg border p-4 mb-5" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
              <h3 className="text-sm font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--color-muted)' }}>Production Schedule</h3>
              <div className="grid grid-cols-3 gap-4 mb-3">
                {([
                  { key: 'prepWeeks', label: 'Prep Weeks' },
                  { key: 'shootWeeks', label: 'Shoot Weeks' },
                  { key: 'postWeeks', label: 'Post Weeks' },
                ] as const).map(({ key, label }) => (
                  <div key={key}>
                    <label className="block text-sm mb-1" style={{ color: 'var(--color-muted)' }}>{label}</label>
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      value={calendar[key] || ''}
                      onChange={(e) => updateCalendar(key, parseFloat(e.target.value) || 0)}
                    />
                  </div>
                ))}
              </div>
              {totalWeeks > 0 && (
                <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
                  Total: <strong style={{ color: 'var(--color-foreground)' }}>{totalWeeks}w</strong>
                  <span className="mx-2" style={{ color: 'var(--color-border)' }}>·</span>
                  Prep <strong style={{ color: 'var(--color-foreground)' }}>{calendar.prepWeeks}w</strong>
                  <span className="mx-2" style={{ color: 'var(--color-border)' }}>·</span>
                  Shoot <strong style={{ color: 'var(--color-foreground)' }}>{calendar.shootWeeks}w</strong>
                  <span className="mx-2" style={{ color: 'var(--color-border)' }}>·</span>
                  Post <strong style={{ color: 'var(--color-foreground)' }}>{calendar.postWeeks}w</strong>
                </p>
              )}
            </div>

            {/* Project scale quick-fill */}
            <div className="mb-5">
              <p className="text-sm font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--color-muted)' }}>Quick Populate — Project Scale</p>
              <div className="flex gap-2 flex-wrap">
                {(Object.entries(TSHIRT_SIZES) as [keyof typeof TSHIRT_SIZES, typeof TSHIRT_SIZES[keyof typeof TSHIRT_SIZES]][]).map(([key, size]) => (
                  <button
                    key={key}
                    onClick={() => applyTshirt(key)}
                    className="rounded border px-3 py-1.5 text-sm hover:border-[#5dd3d3] transition-colors text-left"
                    style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-foreground)' }}
                  >
                    <span className="font-semibold">{size.label}</span>
                    <span className="block" style={{ color: 'var(--color-muted)' }}>{size.description}</span>
                    <span className="block mt-0.5" style={{ color: 'var(--color-border)' }}>
                      {size.weeks.prep}p · {size.weeks.shoot}s · {size.weeks.post}po wks
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Crew roster */}
            <div className="rounded-lg border overflow-hidden mb-5" style={{ borderColor: 'var(--color-border)' }}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                    {['Role', 'Phase', '$/week', 'Weeks', 'Total', ''].map((h) => (
                      <th key={h} className="px-3 py-2.5 text-left font-medium" style={{ color: 'var(--color-muted)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {crew.map((c, i) => (
                    <tr key={i} className="border-b hover:bg-[#2e2f45] transition-colors" style={{ borderColor: 'var(--color-border-muted)' }}>
                      <td className="px-3 py-2">
                        <Input value={c.role} onChange={(e) => updateRow(i, 'role', e.target.value)} className="text-sm" />
                      </td>
                      <td className="px-3 py-2">
                        <Select value={c.phase} onChange={(e) => updateRow(i, 'phase', e.target.value)} className="text-sm">
                          {Object.entries(PHASE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </Select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          className="bg-transparent border rounded px-2 py-1 text-sm w-28 focus:outline-none"
                          style={{ color: 'var(--color-foreground)', borderColor: 'var(--color-border)' }}
                          value={c.ratePerWeek === 0 ? '' : c.ratePerWeek.toLocaleString('en-US')}
                          onFocus={e => e.target.select()}
                          onChange={e => updateRow(i, 'ratePerWeek', parseInt(e.target.value.replace(/[^0-9]/g, ''), 10) || 0)}
                        />
                      </td>
                      <td className="px-3 py-2 font-mono text-sm text-center" style={{ color: 'var(--color-muted)' }}>
                        {c.weeks}w
                      </td>
                      <td className="px-3 py-2 font-medium" style={{ color: 'var(--color-foreground)' }}>{formatCurrency(c.ratePerWeek * c.weeks)}</td>
                      <td className="px-3 py-2">
                        <Button size="sm" variant="ghost" onClick={() => removeRow(i)} style={{ color: 'var(--color-danger)' }}>✕</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="p-2" style={{ backgroundColor: 'var(--color-surface)' }}>
                <Button size="sm" variant="ghost" onClick={addRow}>+ Add Role</Button>
              </div>
            </div>

            {/* Additional VFX Spend */}
            <div className="rounded-lg border overflow-hidden mb-5" style={{ borderColor: 'var(--color-border)' }}>
              <div
                className="flex items-center justify-between px-4 py-2.5 border-b"
                style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
              >
                <h3 className="text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--color-muted)' }}>
                  Additional VFX Spend
                </h3>
                <button
                  onClick={populateAdditionalDefaults}
                  className="font-mono text-[10px] px-2 py-1 rounded transition-colors"
                  style={{ color: 'var(--color-muted)', border: '1px solid var(--color-border)' }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
                  onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                  title="Load defaults from S1 budget template (replaces current items)"
                >
                  ↺ Load Defaults
                </button>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                    <th className="px-3 py-2 text-left font-medium" style={{ color: 'var(--color-muted)' }}>Item</th>
                    <th className="px-3 py-2 text-left font-medium" style={{ color: 'var(--color-muted)' }}>Amount</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {additionalSpend.map((item, i) => (
                    <tr key={i} className="border-b hover:bg-[#2e2f45] transition-colors" style={{ borderColor: 'var(--color-border-muted)' }}>
                      <td className="px-3 py-2">
                        <Input
                          value={item.label}
                          onChange={e => updateAdditionalRow(i, 'label', e.target.value)}
                          className="text-sm"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          className="bg-transparent border rounded px-2 py-1 text-sm w-36 focus:outline-none"
                          style={{ color: 'var(--color-foreground)', borderColor: 'var(--color-border)' }}
                          value={item.amount === 0 ? '' : item.amount.toLocaleString('en-US')}
                          onFocus={e => e.target.select()}
                          onChange={e => updateAdditionalRow(i, 'amount', parseInt(e.target.value.replace(/[^0-9]/g, ''), 10) || 0)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <Button size="sm" variant="ghost" onClick={() => removeAdditionalRow(i)} style={{ color: 'var(--color-danger)' }}>✕</Button>
                      </td>
                    </tr>
                  ))}
                  {additionalSpend.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-3 py-4 text-sm text-center" style={{ color: 'var(--color-border)' }}>
                        No items — click Load Defaults or add manually
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="p-2 flex items-center justify-between" style={{ backgroundColor: 'var(--color-surface)' }}>
                <Button size="sm" variant="ghost" onClick={addAdditionalRow}>+ Add Item</Button>
                {additionalSpend.length > 0 && (
                  <span className="text-sm font-medium pr-2" style={{ color: 'var(--color-foreground)' }}>
                    {formatCurrency(additionalTotal)}
                  </span>
                )}
              </div>
            </div>

            {/* Overhead config */}
            <div className="rounded-lg border p-4" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
              <h3 className="text-sm font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--color-muted)' }}>Overhead Rates</h3>
              <div className="grid grid-cols-4 gap-3">
                {([
                  { key: 'fringePct', label: 'Fringes' },
                  { key: 'kitPct', label: 'Kit Rentals' },
                  { key: 'travelPct', label: 'Travel & Living' },
                  { key: 'miscPct', label: 'VFX Misc' },
                ] as const).map(({ key, label }) => (
                  <div key={key}>
                    <label className="block text-sm mb-1" style={{ color: 'var(--color-muted)' }}>{label}</label>
                    <div className="flex items-center gap-1">
                      <Input
                        type="number" min={0} max={100} step={0.5}
                        value={overhead[key]}
                        onChange={(e) => updateOverhead(key, parseFloat(e.target.value) || 0)}
                        className="text-sm"
                      />
                      <span className="text-sm shrink-0" style={{ color: 'var(--color-muted)' }}>%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: cost summary */}
          <div className="w-64 border-l p-4 shrink-0 overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
            <h3 className="text-sm font-semibold uppercase tracking-wider mb-4" style={{ color: 'var(--color-muted)' }}>Cost Summary</h3>

            <div className="rounded-lg border p-3 mb-4 text-center" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
              <p className="text-3xl font-bold" style={{ color: 'var(--color-accent)' }}>{formatCurrency(grandTotal)}</p>
              <p className="text-sm mt-1" style={{ color: 'var(--color-muted)' }}>Total Overhead</p>
            </div>

            {/* Labor */}
            <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--color-muted)' }}>Labor</p>
            <div className="space-y-2 mb-4">
              {[
                { label: 'Base Labor', value: laborTotal },
                { label: `Fringes (${overhead.fringePct}%)`, value: fringes },
                { label: `Travel & Living (${overhead.travelPct}%)`, value: travel },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between text-sm">
                  <span style={{ color: 'var(--color-muted)' }}>{row.label}</span>
                  <span style={{ color: 'var(--color-foreground)' }}>{formatCurrency(row.value)}</span>
                </div>
              ))}
              <div className="border-t pt-2 flex items-center justify-between text-sm font-semibold" style={{ borderColor: 'var(--color-border)' }}>
                <span style={{ color: 'var(--color-muted)' }}>Subtotal</span>
                <span style={{ color: 'var(--color-foreground)' }}>{formatCurrency(laborTotal + fringes + travel)}</span>
              </div>
            </div>

            {/* Additional VFX Spend + Overhead */}
            <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--color-muted)' }}>Additional VFX Spend</p>
            <div className="space-y-1.5 mb-4">
              {additionalSpend.map((item, i) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="truncate pr-2" style={{ color: 'var(--color-muted)' }}>{item.label}</span>
                  <span className="shrink-0" style={{ color: 'var(--color-foreground)' }}>{formatCurrency(item.amount)}</span>
                </div>
              ))}
              {[
                { label: `Kit Rentals (${overhead.kitPct}%)`, value: kit },
                { label: `VFX Misc (${overhead.miscPct}%)`, value: misc },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between text-sm">
                  <span style={{ color: 'var(--color-muted)' }}>{row.label}</span>
                  <span style={{ color: 'var(--color-foreground)' }}>{formatCurrency(row.value)}</span>
                </div>
              ))}
              <div className="border-t pt-2 flex items-center justify-between text-sm font-semibold" style={{ borderColor: 'var(--color-border)' }}>
                <span style={{ color: 'var(--color-muted)' }}>Subtotal</span>
                <span style={{ color: 'var(--color-foreground)' }}>{formatCurrency(additionalTotal + kit + misc)}</span>
              </div>
            </div>

            {/* Grand total */}
            <div className="border-t pt-3 flex items-center justify-between text-sm font-bold" style={{ borderColor: 'var(--color-border)' }}>
              <span style={{ color: 'var(--color-foreground)' }}>Total</span>
              <span style={{ color: 'var(--color-accent)' }}>{formatCurrency(grandTotal)}</span>
            </div>

            {/* By Phase */}
            {totalWeeks > 0 && crew.length > 0 && (
              <div className="mt-5">
                <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--color-muted)' }}>By Phase</p>
                {(['prep', 'shoot', 'post'] as const).map((phase) => {
                  const amount = phaseLabor(phase)
                  if (amount === 0) return null
                  return (
                    <div key={phase} className="flex items-center justify-between text-sm mb-1">
                      <span style={{ color: 'var(--color-muted)' }}>{PHASE_LABELS[phase]}</span>
                      <span style={{ color: 'var(--color-foreground)' }}>{formatCurrency(amount)}</span>
                    </div>
                  )
                })}
              </div>
            )}

            {totalWeeks > 0 && (
              <div className="mt-5">
                <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--color-muted)' }}>Schedule</p>
                {([['Prep', calendar.prepWeeks], ['Shoot', calendar.shootWeeks], ['Post', calendar.postWeeks]] as const).map(([label, wks]) => (
                  wks > 0 ? (
                    <div key={label} className="flex items-center justify-between text-sm mb-1">
                      <span style={{ color: 'var(--color-muted)' }}>{label}</span>
                      <span style={{ color: 'var(--color-foreground)' }}>{wks}w</span>
                    </div>
                  ) : null
                ))}
                <div className="border-t pt-1.5 flex items-center justify-between text-sm mt-1" style={{ borderColor: 'var(--color-border)' }}>
                  <span style={{ color: 'var(--color-muted)' }}>Total</span>
                  <span style={{ color: 'var(--color-foreground)' }}>{totalWeeks}w</span>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-base" style={{ color: 'var(--color-muted)' }}>Select or create a scenario in the Ballpark tab first.</p>
        </div>
      )}
    </div>
  )
}
