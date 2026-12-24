import { useEffect, useState } from 'react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useAuth } from '../../context/AuthContext'
import {
  DEFAULT_TIMEZONE,
  WEEKDAY_LABELS,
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
          setError(err instanceof Error ? err.message : 'Could not load notification settings')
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
      setError(err instanceof Error ? err.message : 'Could not save notification settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 animate-fade-up">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">Notification hours</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Choose the days and hours when message alerts can appear. Messages still arrive in the
            app during quiet hours.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Done
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-ink-muted">Loading your schedule…</p>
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
              <span className="block text-sm font-semibold text-ink">Use a weekly schedule</span>
              <span className="mt-0.5 block text-xs text-ink-muted">
                Off means alerts can arrive at any time. On uses the days and hours below.
              </span>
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
              Weekdays 7am–6pm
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
              Always
            </Button>
          </div>

          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Time zone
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
              Defaults to Pacific Time. Change this if you are working in another time zone.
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
                      {WEEKDAY_LABELS[day]}
                    </label>
                    <label className="flex items-center gap-2 text-xs text-ink-muted">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-teal"
                        checked={window.allDay}
                        disabled={!prefs.scheduleEnabled || !window.enabled}
                        onChange={(event) => updateDay(day, { allDay: event.target.checked })}
                      />
                      All day
                    </label>
                  </div>
                  {!window.allDay && (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                          From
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
                          Until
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
                      This window continues past midnight into the next morning.
                    </p>
                  )}
                </li>
              )
            })}
          </ul>

          {error && <p className="text-sm text-rose">{error}</p>}
          {saved && <p className="text-sm text-emerald">Schedule saved.</p>}

          <Button type="button" disabled={saving || !userId} onClick={() => void save()}>
            {saving ? 'Saving…' : 'Save schedule'}
          </Button>
        </>
      )}
    </Card>
  )
}
