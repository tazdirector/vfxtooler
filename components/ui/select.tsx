import { cn } from '@/lib/utils'
import { type SelectHTMLAttributes, forwardRef } from 'react'

const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'w-full border border-[#383951] bg-[#1e1f2e] px-3 py-1.5 font-mono text-[13px] text-[#c4c6e4]',
        'focus:outline-none focus:border-[#5dd3d3] transition-colors cursor-pointer',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
)
Select.displayName = 'Select'

export { Select }
