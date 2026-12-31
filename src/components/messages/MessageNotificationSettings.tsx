import { useEffect, useState } from 'react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useAuth } from '../../context/AuthContext'
import { useLocale } from '../../context/LocaleContext'
import type { MessageKey } from '../../i18n'
import {
  DEFAULT_TIMEZONE,
  WEEKDAYS,
  defaultPreferences,
  loadMessageNotificationPreferences,
  overnightWindow,
  saveMessageNotificationPreferences,
  weekdayPreset,
  type DayWindow,
  type MessageNotificationPreferences,
  type Weekday,
} from '../../lib/notificationPreferences'

interface Props {
  onClose: () => void
}

export function MessageNotificationSettings({ onClose }: Props) {
  const { session } = useAuth()
  const { t } = useLocale()
  const userId = session?.user.id
  const [prefs, setPrefs] = useState<MessageNotificationPreferences>(defaultPreferences)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    setLoading(true)
    void loadMessageNotificationPreferences(userId)
      .then((next) => {
        if (!cancelled) setPrefs(next)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('alerts.loadFailed'))
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  function updateDay(day: Weekday, patch: Partial<DayWindow>) {
    setSaved(false)
    setPrefs((current) => ({
      ...current,
      days: {
        ...current.days,
        [day]: { ...current.days[day], ...patch },
      },
    }))
  }

  async function save() {
    if (!userId) return
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      await saveMessageNotificationPreferences(userId, {
        ...prefs,
        timezone: prefs.timezone.trim() || DEFAULT_TIMEZONE,
      })
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('alerts.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 animate-fade-up">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">{t('alerts.hoursTitle')}</h2>
          <p className="mt-1 text-sm text-ink-muted">{t('alerts.hoursHint')}</p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          {t('alerts.done')}
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-ink-muted">{t('alerts.loading')}</p>
      ) : (
        <>
          <label className="flex items-start gap-3 rounded-md border border-border p-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-teal"
              checked={prefs.scheduleEnabled}
              onChange={(event) => {
                setSaved(false)
                setPrefs((current) => ({ ...current, scheduleEnabled: event.target.checked }))
              }}
            />
            <span>
              <span className="block text-sm font-semibold text-ink">{t('alerts.weekly')}</span>
              <span className="mt-0.5 block text-xs text-ink-muted">{t('alerts.weeklyHint')}</span>
            </span>
          </label>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSaved(false)
                setPrefs((current) => ({
                  ...current,
                  scheduleEnabled: true,
                  days: weekdayPreset(),
                }))
              }}
            >
              {t('alerts.weekdays')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSaved(false)
                setPrefs((current) => ({
                  ...current,
                  scheduleEnabled: false,
                  days: defaultPreferences().days,
                }))
              }}
            >
              {t('alerts.always')}
            </Button>
          </div>

          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {t('alerts.timezone')}
            </span>
            <input
              type="text"
              value={prefs.timezone}
              onChange={(event) => {
                setSaved(false)
                setPrefs((current) => ({ ...current, timezone: event.target.value }))
              }}
              className="mt-1 h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
            />
            <span className="mt-1 block text-xs text-ink-muted">
              {t('alerts.timezoneHint')}
            </span>
          </label>

          <ul className="space-y-3">
            {WEEKDAYS.map((day) => {
              const window = prefs.days[day]
              return (
                <li key={day} className="rounded-md border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-teal"
                        checked={window.enabled}
                        disabled={!prefs.scheduleEnabled}
                        onChange={(event) => updateDay(day, { enabled: event.target.checked })}
                      />
                      {t(`day.${day}` as MessageKey)}
                    </label>
                    <label className="flex items-center gap-2 text-xs text-ink-muted">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-teal"
                        checked={window.allDay}
                        disabled={!prefs.scheduleEnabled || !window.enabled}
                        onChange={(event) => updateDay(day, { allDay: event.target.checked })}
                      />
                      {t('alerts.allDay')}
                    </label>
                  </div>
                  {!window.allDay && (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                          {t('alerts.from')}
                        </span>
                        <input
                          type="time"
                          value={window.start}
                          disabled={!prefs.scheduleEnabled || !window.enabled}
                          onChange={(event) => updateDay(day, { start: event.target.value })}
                          className="mt-1 h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                          {t('alerts.until')}
                        </span>
                        <input
                          type="time"
                          value={window.end}
                          disabled={!prefs.scheduleEnabled || !window.enabled}
                          onChange={(event) => updateDay(day, { end: event.target.value })}
                          className="mt-1 h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
                        />
                      </label>
                    </div>
                  )}
                  {overnightWindow(window) && (
                    <p className="mt-2 text-xs text-ink-muted">
                      {t('alerts.overnight')}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>

          {error && <p className="text-sm text-rose">{error}</p>}
          {saved && <p className="text-sm text-emerald">{t('alerts.saved')}</p>}

          <Button type="button" disabled={saving || !userId} onClick={() => void save()}>
            {saving ? t('common.saving') : t('alerts.save')}
          </Button>
        </>
      )}
    </Card>
  )
}
