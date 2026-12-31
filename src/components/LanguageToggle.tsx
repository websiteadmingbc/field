import { useLocale } from '../context/LocaleContext'
import { cn } from '../lib/utils'
import type { AppLocale } from '../i18n'

export function LanguageToggle({
  variant = 'default',
  className,
}: {
  variant?: 'default' | 'sidebar' | 'icon'
  className?: string
}) {
  const { locale, setLocale, t } = useLocale()

  function button(next: AppLocale, label: string) {
    const active = locale === next
    if (variant === 'sidebar') {
      return (
        <button
          type="button"
          onClick={() => setLocale(next)}
          className={cn(
            'flex-1 rounded-md px-2 py-1.5 text-xs font-semibold uppercase tracking-wide transition',
            active ? 'bg-teal-fill text-on-teal' : 'text-white/70 hover:bg-white/5 hover:text-white',
          )}
          aria-pressed={active}
        >
          {label}
        </button>
      )
    }
    return (
      <button
        type="button"
        onClick={() => setLocale(next)}
        className={cn(
          'rounded-md px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide transition',
          active
            ? 'bg-teal-fill text-on-teal'
            : 'border border-border bg-surface-raised text-ink-muted hover:text-ink',
        )}
        aria-pressed={active}
      >
        {label}
      </button>
    )
  }

  if (variant === 'sidebar') {
    return (
      <div className={cn('space-y-1.5', className)}>
        <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">
          {t('lang.label')}
        </p>
        <div className="flex gap-1 rounded-md border border-gold-line/30 bg-white/5 p-1">
          {button('en', 'EN')}
          {button('es', 'ES')}
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn('inline-flex items-center gap-1', className)}
      role="group"
      aria-label={t('lang.label')}
    >
      {button('en', 'EN')}
      {button('es', 'ES')}
    </div>
  )
}
