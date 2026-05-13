'use client'
import { useEffect, useRef, useState } from 'react'

export function ShotCountEditor({ projectId, initialShots }: { projectId: string; initialShots: number }) {
  const [shots, setShots] = useState(initialShots)
  const [editing, setEditing] = useState(false)
  const [inputVal, setInputVal] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function handler(e: Event) {
      const { projectId: pid, totalShots } = (e as CustomEvent<{ projectId: string; totalShots: number }>).detail
      if (pid === projectId) setShots(totalShots)
    }
    window.addEventListener('vfx:shotsUpdated', handler)
    return () => window.removeEventListener('vfx:shotsUpdated', handler)
  }, [projectId])

  function startEdit() {
    setInputVal(shots.toString())
    setEditing(true)
  }

  async function save() {
    const raw = parseInt(inputVal.replace(/[^0-9]/g, ''), 10)
    if (!isNaN(raw) && raw > 0 && raw !== shots) {
      setSaving(true)
      await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ totalShots: raw }),
      })
      setShots(raw)
      window.dispatchEvent(new CustomEvent('vfx:shotsUpdated', { detail: { projectId, totalShots: raw } }))
      setSaving(false)
    }
    setEditing(false)
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoFocus
        className="font-mono text-3xl font-bold bg-transparent focus:outline-none border-b-2 w-full mb-1"
        style={{ color: 'var(--color-accent)', borderColor: 'var(--color-accent)' }}
        value={inputVal}
        onChange={e => setInputVal(e.target.value.replace(/[^0-9]/g, ''))}
        onFocus={e => e.target.select()}
        onBlur={save}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); save() }
          if (e.key === 'Escape') setEditing(false)
        }}
      />
    )
  }

  return (
    <button
      onClick={startEdit}
      className="font-mono text-3xl font-bold text-left mb-1 group/shot flex items-baseline gap-1.5"
      style={{ color: saving ? 'var(--color-muted)' : 'var(--color-accent)' }}
      title="Click to edit shot count"
    >
      {shots.toLocaleString('en-US')}
      <span
        className="opacity-0 group-hover/shot:opacity-60 transition-opacity"
        style={{ color: 'var(--color-accent)', fontSize: '13px' }}
      >
        ✎
      </span>
    </button>
  )
}
