'use client'
import { useRef, useState } from 'react'

interface Props {
  initialTags: string[]
  suggestions: string[]
  onSave: (tags: string[]) => void
  onDone: () => void
}

export function KeywordEditor({ initialTags, suggestions, onSave, onDone }: Props) {
  const [tags, setTags] = useState(initialTags)
  const tagsRef = useRef(initialTags)
  const [input, setInput] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const saving = useRef(false)

  function addTag(raw: string) {
    const t = raw.trim()
    if (!t || tagsRef.current.some(x => x.toLowerCase() === t.toLowerCase())) return
    const next = [...tagsRef.current, t]
    tagsRef.current = next
    setTags(next)
    setInput('')
  }

  function removeTag(t: string) {
    const next = tagsRef.current.filter(x => x !== t)
    tagsRef.current = next
    setTags(next)
  }

  function save() {
    if (saving.current) return
    saving.current = true
    onSave(tagsRef.current)
    onDone()
  }

  // Suggestions that partially match input (excluding already-added tags)
  const filtered = input.length >= 1
    ? suggestions.filter(
        s => s.toLowerCase().includes(input.toLowerCase()) &&
          !tagsRef.current.some(t => t.toLowerCase() === s.toLowerCase())
      )
    : []

  // True when the typed text doesn't exactly match any existing project keyword
  const isNewTag =
    input.length >= 1 &&
    !suggestions.some(s => s.toLowerCase() === input.toLowerCase()) &&
    !tagsRef.current.some(t => t.toLowerCase() === input.toLowerCase())

  const showDropdown = filtered.length > 0 || isNewTag

  return (
    <div className="relative">
      <div
        className="flex flex-wrap gap-1 p-1 rounded min-h-[28px] cursor-text"
        style={{ border: '1px solid var(--color-accent)', backgroundColor: 'rgba(93,211,211,0.04)' }}
        onClick={() => inputRef.current?.focus()}
      >
        {tags.map(tag => (
          <span
            key={tag}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs"
            style={{ color: 'var(--color-accent)', backgroundColor: 'rgba(93,211,211,0.12)', border: '1px solid rgba(93,211,211,0.25)' }}
          >
            {tag}
            <button
              onMouseDown={e => { e.preventDefault(); removeTag(tag) }}
              className="ml-0.5 hover:opacity-100 opacity-50 transition-opacity leading-none"
              style={{ fontSize: '13px' }}
            >×</button>
          </span>
        ))}
        <input
          ref={inputRef}
          autoFocus
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              // Only add if it's an existing keyword — new tags require clicking "Create"
              if (filtered.length > 0) addTag(filtered[0])
            }
            if (e.key === 'Backspace' && !input && tagsRef.current.length) {
              removeTag(tagsRef.current[tagsRef.current.length - 1])
            }
            if (e.key === 'Escape') save()
            if (e.key === 'Tab') {
              e.preventDefault()
              // Tab picks first existing suggestion only — won't bypass "Create" confirmation
              if (filtered[0]) addTag(filtered[0])
            }
          }}
          onBlur={() => setTimeout(save, 100)}
          placeholder={tags.length === 0 ? 'add tags...' : ''}
          className="flex-1 min-w-[60px] bg-transparent text-xs focus:outline-none"
          style={{ color: 'var(--color-foreground)' }}
        />
      </div>

      {showDropdown && (
        <div
          className="absolute left-0 z-50 py-1 rounded"
          style={{
            top: '100%', marginTop: '2px', minWidth: '180px',
            backgroundColor: 'var(--color-surface-raised)',
            border: '1px solid var(--color-border)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
          }}
        >
          {filtered.map(s => (
            <button
              key={s}
              onMouseDown={e => { e.preventDefault(); addTag(s) }}
              className="w-full text-left px-2.5 py-1.5 text-xs transition-colors"
              style={{ color: 'var(--color-foreground)' }}
              onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'rgba(93,211,211,0.08)')}
              onMouseLeave={e => (e.currentTarget.style.backgroundColor = '')}
            >
              {s}
            </button>
          ))}

          {isNewTag && (
            <>
              {filtered.length > 0 && (
                <div style={{ borderTop: '1px solid var(--color-border-muted)', margin: '2px 0' }} />
              )}
              <button
                onMouseDown={e => { e.preventDefault(); addTag(input) }}
                className="w-full text-left px-2.5 py-1.5 text-xs transition-colors flex items-center gap-1.5"
                style={{ color: 'var(--color-warning)' }}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'rgba(245,160,40,0.08)')}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = '')}
              >
                <span style={{ fontSize: '11px' }}>✚</span>
                <span>Create: <strong>{input}</strong></span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
