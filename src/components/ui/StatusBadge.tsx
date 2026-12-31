import type { JobStatus } from '../../types'
import { useLocale } from '../../context/LocaleContext'
import { cn, localizedStatusLabel, statusLabel, statusTone } from '../../lib/utils'

export function StatusBadge({
  status,
  className,
  localized = true,
}: {
  status: JobStatus
  className?: string
  localized?: boolean
}) {
  useLocale()
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em]',
        statusTone(status),
        className,
      )}
    >
      {localized ? localizedStatusLabel(status) : statusLabel(status)}
    </span>
  )
}
