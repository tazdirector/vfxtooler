'use client'
import { useState } from 'react'

export function ProjectNameEditor({ projectId, initialName }: { projectId: string; initialName: string }) {
  const [name, setName] = useState(initialName)
  const [editing, setEditing] = useState(false)
  const [inputVal, setInputVal] = useState('')
  const [saving, setSaving] = useState(false)

  function startEdit() {
    setInputVal(name)
    setEditing(true)
  }

  async function save() {
    const trimmed = inputVal.trim()
    if (trimmed && trimmed !== name) {
      setSaving(true)
      await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      })
      setName(trimmed)
      setSaving(false)
    }
    setEditing(false)
  }

  if (editing) {
    return (
      <input
        type="text"
        autoFocus
        className="font-mono text-3xl font-bold uppercase tracking-wide bg-transparent focus:outline-none border-b-2 w-full mb-1"
        style={{ color: 'var(--color-foreground)', borderColor: 'var(--color-accent)' }}
        value={inputVal}
        onChange={e => setInputVal(e.target.value)}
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
      className="font-mono text-3xl font-bold uppercase tracking-wide text-left mb-1 group/name flex items-baseline gap-2"
      style={{ color: saving ? 'var(--color-muted)' : 'var(--color-foreground)' }}
      title="Click to edit project name"
    >
      {name}
      <span
        className="opacity-0 group-hover/name:opacity-60 transition-opacity"
        style={{ color: 'var(--color-muted)', fontSize: '13px' }}
      >
        ✎
      </span>
    </button>
  )
}
