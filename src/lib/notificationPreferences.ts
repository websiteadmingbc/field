import { getSupabase, isSupabaseConfigured } from './supabase/client'

export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type Weekday = (typeof WEEKDAYS)[number]

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  sun: 'Sunday',
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
}

export const DEFAULT_TIMEZONE = 'America/Los_Angeles'

export interface DayWindow {
  enabled: boolean
  allDay: boolean
  start: string
  end: string
}

export interface MessageNotificationPreferences {
  timezone: string
  scheduleEnabled: boolean
  days: Record<Weekday, DayWindow>
}

const DEMO_KEY = 'britton-field-message-notification-prefs'

export function defaultDayWindow(): DayWindow {
  return { enabled: true, allDay: true, start: '07:00', end: '18:00' }
}

export function defaultDays(): Record<Weekday, DayWindow> {
  return {
    sun: defaultDayWindow(),
    mon: defaultDayWindow(),
    tue: defaultDayWindow(),
    wed: defaultDayWindow(),
    thu: defaultDayWindow(),
    fri: defaultDayWindow(),
    sat: defaultDayWindow(),
  }
}

export function defaultPreferences(): MessageNotificationPreferences {
  return {
    timezone: DEFAULT_TIMEZONE,
    scheduleEnabled: false,
    days: defaultDays(),
  }
}

export function weekdayPreset(): Record<Weekday, DayWindow> {
  const work = { enabled: true, allDay: false, start: '07:00', end: '18:00' }
  const off = { enabled: false, allDay: false, start: '07:00', end: '18:00' }
  return {
    sun: { ...off },
    mon: { ...work },
    tue: { ...work },
    wed: { ...work },
    thu: { ...work },
    fri: { ...work },
    sat: { ...off },
  }
}

function asTime(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^\d{2}:\d{2}$/.test(value) ? value : fallback
}

function parseDay(value: unknown): DayWindow {
  const fallback = defaultDayWindow()
  if (!value || typeof value !== 'object') return fallback
  const row = value as Record<string, unknown>
  return {
    enabled: row.enabled !== false,
    allDay: row.allDay !== false,
    start: asTime(row.start, fallback.start),
    end: asTime(row.end, fallback.end),
  }
}

export function parsePreferences(row: {
  timezone?: unknown
  schedule_enabled?: unknown
  days?: unknown
} | null): MessageNotificationPreferences {
  const defaults = defaultPreferences()
  if (!row) return defaults
  const days = defaultDays()
  const rawDays = row.days && typeof row.days === 'object' ? (row.days as Record<string, unknown>) : {}
  for (const day of WEEKDAYS) {
    days[day] = parseDay(rawDays[day])
  }
  return {
    timezone:
      typeof row.timezone === 'string' && row.timezone.trim()
        ? row.timezone.trim()
        : defaults.timezone,
    scheduleEnabled: row.schedule_enabled === true,
    days,
  }
}

function readDemo(): MessageNotificationPreferences {
  try {
    const raw = localStorage.getItem(DEMO_KEY)
    if (!raw) return defaultPreferences()
    return parsePreferences(JSON.parse(raw) as Record<string, unknown>)
  } catch {
    return defaultPreferences()
  }
}

function writeDemo(prefs: MessageNotificationPreferences) {
  localStorage.setItem(
    DEMO_KEY,
    JSON.stringify({
      timezone: prefs.timezone,
      schedule_enabled: prefs.scheduleEnabled,
      days: prefs.days,
    }),
  )
}

export async function loadMessageNotificationPreferences(
  userId: string,
): Promise<MessageNotificationPreferences> {
  if (!isSupabaseConfigured()) return readDemo()
  const supabase = getSupabase()
  if (!supabase) return defaultPreferences()
  const { data, error } = await supabase
    .from('message_notification_preferences')
    .select('timezone, schedule_enabled, days')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return parsePreferences(data)
}

export async function saveMessageNotificationPreferences(
  userId: string,
  prefs: MessageNotificationPreferences,
): Promise<void> {
  const payload = {
    user_id: userId,
    timezone: prefs.timezone.trim() || DEFAULT_TIMEZONE,
    schedule_enabled: prefs.scheduleEnabled,
    days: prefs.days,
    updated_at: new Date().toISOString(),
  }
  if (!isSupabaseConfigured()) {
    writeDemo(prefs)
    return
  }
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase is not configured')
  const { error } = await supabase.from('message_notification_preferences').upsert(payload)
  if (error) throw error
}

export function overnightWindow(day: DayWindow): boolean {
  return day.enabled && !day.allDay && day.start > day.end
}
