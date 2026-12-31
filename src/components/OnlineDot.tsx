import { useLocale } from '../context/LocaleContext'
import { cn } from '../lib/utils'

export function OnlineDot({
  online,
  className,
  label = true,
  localized = true,
}: {
  online: boolean
  className?: string
  label?: boolean
  localized?: boolean
}) {
  const { t } = useLocale()
  if (!online) return null
  const text = localized ? t('common.online') : 'Online'
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold text-emerald', className)}>
      <span className="h-2 w-2 rounded-full bg-emerald" aria-hidden />
      {label ? text : <span className="sr-only">{text}</span>}
    </span>
  )
}
