import { cn } from '../lib/utils'

export function OnlineDot({
  online,
  className,
  label = true,
}: {
  online: boolean
  className?: string
  label?: boolean
}) {
  if (!online) return null
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold text-emerald', className)}>
      <span className="h-2 w-2 rounded-full bg-emerald" aria-hidden />
      {label ? 'Online' : <span className="sr-only">Online</span>}
    </span>
  )
}
