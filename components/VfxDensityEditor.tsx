'use client'
import { useRef, useState } from 'react'

export function VfxDensityEditor({ projectId, initialPct }: { projectId: string; initialPct: number }) {
  const [pct, setPct] = useState(initialPct)
  const [editing, setEditing] = useState(false)
  const [inputVal, setInputVal] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function startEdit() { setInputVal(pct.toString()); setEditing(true) }

  async function save() {
    const raw = parseFloat(inputVal.replace(/[^0-9.]/g, ''))
    const clamped = Math.min(100, Math.max(0, raw))
    if (!isNaN(clamped) && clamped !== pct) {
      setSaving(true)
      await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vfxDensityPct: clamped }),
      })
      setPct(clamped)
      window.dispatchEvent(new CustomEvent('vfx:densityUpdated', { detail: { vfxDensityPct: clamped } }))
      setSaving(false)
    }
    setEditing(false)
  }

  if (editing) {
    return (
      <span className="flex items-baseline gap-0.5">
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          autoFocus
          className="font-mono text-3xl font-bold bg-transparent focus:outline-none border-b-2 w-16 mb-1"
          style={{ color: 'var(--color-accent)', borderColor: 'var(--color-accent)' }}
          value={inputVal}
          onChange={e => setInputVal(e.target.value.replace(/[^0-9.]/g, ''))}
          onFocus={e => e.target.select()}
          onBlur={save}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); save() }
            if (e.key === 'Escape') setEditing(false)
          }}
        />
        <span className="font-mono text-3xl font-bold" style={{ color: 'var(--color-accent)' }}>%</span>
      </span>
    )
  }

  return (
    <button
      onClick={startEdit}
      className="font-mono text-3xl font-bold text-left mb-1 group/dens flex items-baseline gap-1.5"
      style={{ color: saving ? 'var(--color-muted)' : 'var(--color-accent)' }}
      title="Click to edit VFX density"
    >
      {pct}%
      <span
        className="opacity-0 group-hover/dens:opacity-60 transition-opacity"
        style={{ color: 'var(--color-accent)', fontSize: '13px' }}
      >
        ✎
      </span>
    </button>
  )
}
