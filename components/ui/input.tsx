import { cn } from '@/lib/utils'
import { type InputHTMLAttributes, forwardRef } from 'react'

const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'w-full border border-[#383951] bg-[#1e1f2e] px-3 py-1.5 font-mono text-[13px] text-[#c4c6e4] placeholder:text-[#3e4058]',
        'focus:outline-none focus:border-[#5dd3d3] transition-colors',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        className
      )}
      {...props}
    />
  )
)
Input.displayName = 'Input'

export { Input }
