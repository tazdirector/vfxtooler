'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '', label: 'Overview', cli: '~' },
  { href: '/scripts', label: 'Script Breakdown', cli: '01' },
  { href: '/ballpark', label: 'Ballpark Engine', cli: '02' },
  { href: '/crew', label: 'Crew & Overhead', cli: '03' },
  { href: '/dashboard', label: 'Summary', cli: '04' },
]

export function ProjectNav({ projectId }: { projectId: string }) {
  const pathname = usePathname()
  const base = `/projects/${projectId}`

  return (
    <nav className="px-2 space-y-0.5">
      <p className="px-3 py-2 text-[11px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--color-muted)' }}>
        // modules
      </p>
      {NAV.map((item) => {
        const href = `${base}${item.href}`
        const active = item.href === ''
          ? pathname === base
          : pathname.startsWith(href)
        return (
          <Link
            key={item.href}
            href={href}
            className={cn(
              'flex items-center gap-3 px-3 py-2 font-mono text-xs uppercase tracking-wider transition-colors border',
              active
                ? 'border-[#5dd3d3]/30 bg-[#5dd3d3]/8 text-[#5dd3d3]'
                : 'border-transparent text-[#5c5e7a] hover:text-[#c4c6e4] hover:border-[#383951]'
            )}
          >
            <span className="text-[11px] font-bold w-4 shrink-0" style={{ color: active ? 'var(--color-accent)' : 'var(--color-border)' }}>
              {item.cli}
            </span>
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}
