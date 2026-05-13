'use client'
import { cn } from '@/lib/utils'
import { type ButtonHTMLAttributes, forwardRef } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'secondary', size = 'md', children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 font-mono font-bold uppercase tracking-widest transition-colors focus-visible:outline-none disabled:opacity-40 disabled:cursor-not-allowed',
          {
            'bg-[#7e5fb0] text-[#e8e9f8] hover:bg-[#6e4fa0]': variant === 'primary',
            'border border-[#383951] bg-[#262738] text-[#c4c6e4] hover:border-[#5c5e7a] hover:text-[#e8e9f8]': variant === 'secondary',
            'text-[#8082a8] hover:text-[#c4c6e4] hover:bg-[#2e2f45]': variant === 'ghost',
            'border border-[#d76f9a]/40 bg-[#d76f9a]/10 text-[#d76f9a] hover:bg-[#d76f9a]/20': variant === 'danger',
          },
          {
            'text-[10px] px-2 py-1': size === 'sm',
            'text-[10px] px-3 py-2': size === 'md',
            'text-xs px-4 py-2.5': size === 'lg',
          },
          className
        )}
        {...props}
      >
        {children}
      </button>
    )
  }
)
Button.displayName = 'Button'

export { Button }
