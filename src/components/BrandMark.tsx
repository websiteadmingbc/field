import { cn } from '../lib/utils'

/** Compact mark inspired by Great Britton Construction branding */
export function BrandMark({ className }: { className?: string }) {
  return (
    <div className={cn('min-w-0 leading-tight', className)}>
      <p className="font-display text-lg font-semibold uppercase tracking-[0.06em] text-white">
        Britton Field
      </p>
      <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-teal">
        Great Britton Construction
      </p>
    </div>
  )
}
