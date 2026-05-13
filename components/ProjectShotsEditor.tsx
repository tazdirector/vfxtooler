'use client'
import { useEffect, useRef, useState } from 'react'

export function ProjectShotsEditor({ projectId, initialShots }: { projectId: string; initialShots: number }) {
  const [shots, setShots] = useState(initialShots)
  const [editing, setEditing] = useState(false)
  const [input, setInput] = useState('')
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
    setInput(shots.toString())
    setEditing(true)
  }

  async function commit() {
    const raw = parseInt(input, 10)
    if (isNaN(raw) || raw <= 0) { setEditing(false); return }
    setSaving(true)
    setEditing(false)
    await fetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ totalShots: raw }),
    })
    setShots(raw)
    window.dispatchEvent(new CustomEvent('vfx:shotsUpdated', { detail: { projectId, totalShots: raw } }))
    setSaving(false)
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        autoFocus
        type="text"
        inputMode="numeric"
        className="font-mono text-[11px] bg-transparent border-b focus:outline-none w-16"
        style={{ color: 'var(--color-foreground)', borderColor: 'var(--color-accent)' }}
        value={input}
        onChange={e => setInput(e.target.value.replace(/[^0-9]/g, ''))}
        onFocus={e => e.target.select()}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') { inputRef.current?.blur() }
          if (e.key === 'Escape') setEditing(false)
        }}
      />
    )
  }

  return (
    <button
      onClick={startEdit}
      className="font-mono text-[11px] group/shots"
      style={{ color: saving ? 'var(--color-muted)' : 'var(--color-muted)' }}
      title="Click to edit shot count"
    >
      {shots.toLocaleString()} shots
      <span className="opacity-0 group-hover/shots:opacity-50 transition-opacity ml-1" style={{ fontSize: '9px' }}>✎</span>
    </button>
  )
}
