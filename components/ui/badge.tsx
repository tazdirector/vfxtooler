import { cn } from '@/lib/utils'

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'accent' | 'success' | 'warning' | 'danger' | 'info'
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider border',
        {
          'border-[#383951] bg-[#2e2f45] text-[#5c5e7a]': variant === 'default',
          'border-[#5dd3d3]/30 bg-[#5dd3d3]/10 text-[#5dd3d3]': variant === 'accent',
          'border-[#66d9a0]/30 bg-[#66d9a0]/10 text-[#66d9a0]': variant === 'success',
          'border-[#d4883a]/30 bg-[#d4883a]/10 text-[#d4883a]': variant === 'warning',
          'border-[#d76f9a]/30 bg-[#d76f9a]/10 text-[#d76f9a]': variant === 'danger',
          'border-[#8080c8]/30 bg-[#8080c8]/10 text-[#8080c8]': variant === 'info',
        },
        className
      )}
      {...props}
    />
  )
}
