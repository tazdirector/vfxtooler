'use client'
import { useRef, useState } from 'react'

export function EpisodeCountEditor({ projectId, initialCount }: { projectId: string; initialCount: number }) {
  const [count, setCount] = useState(initialCount)
  const [editing, setEditing] = useState(false)
  const [inputVal, setInputVal] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function startEdit() { setInputVal(count.toString()); setEditing(true) }

  async function save() {
    const raw = parseInt(inputVal.replace(/[^0-9]/g, ''), 10)
    if (!isNaN(raw) && raw >= 1 && raw !== count) {
      setSaving(true)
      await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numEpisodes: raw }),
      })
      setCount(raw)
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
      className="font-mono text-3xl font-bold text-left mb-1 group/ep flex items-baseline gap-1.5"
      style={{ color: saving ? 'var(--color-muted)' : 'var(--color-accent)' }}
      title="Click to edit episode count"
    >
      {count}
      <span
        className="opacity-0 group-hover/ep:opacity-60 transition-opacity"
        style={{ color: 'var(--color-accent)', fontSize: '13px' }}
      >
        ✎
      </span>
    </button>
  )
}
