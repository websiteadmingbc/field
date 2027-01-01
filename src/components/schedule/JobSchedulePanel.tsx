import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, GanttChart, Plus } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLocale } from '../../context/LocaleContext'
import {
  addDaysISO,
  daysBetween,
  milestonesFromScope,
  monthGrid,
} from '../../lib/scheduleScope'
import {
  createJobMilestone,
  deleteJobMilestone,
  listJobMilestones,
  updateJobMilestone,
} from '../../lib/supabase/schedule'
import { cn, formatShortDate, todayISO } from '../../lib/utils'
import {
  MILESTONE_STATUSES,
  milestoneDisplayStatus,
  type JobMilestone,
  type MilestoneDisplayStatus,
  type MilestoneStatus,
} from '../../types/schedule'
import { Button } from '../ui/Button'
import { Card, SectionHeader } from '../ui/Card'
import type { MessageKey } from '../../i18n'

type ViewMode = 'timeline' | 'calendar'

const STATUS_KEYS: Record<MilestoneDisplayStatus, MessageKey> = {
  not_started: 'schedule.notStarted',
  in_progress: 'schedule.inProgress',
  completed: 'schedule.completed',
  on_hold: 'schedule.onHold',
  overdue: 'schedule.overdue',
}

const STATUS_TONE: Record<MilestoneDisplayStatus, string> = {
  not_started: 'bg-surface text-ink-muted border-border',
  in_progress: 'bg-teal-soft text-teal border-gold-line/40',
  completed: 'bg-emerald-soft text-emerald border-emerald/30',
  on_hold: 'bg-amber-soft text-amber border-amber/30',
  overdue: 'bg-rose-soft text-rose border-rose/30',
}

const BAR_TONE: Record<MilestoneDisplayStatus, string> = {
  not_started: 'bg-ink-muted/50',
  in_progress: 'bg-teal-fill',
  completed: 'bg-emerald',
  on_hold: 'bg-amber',
  overdue: 'bg-rose',
}

const fieldClass =
  'mt-1.5 h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink outline-none focus:border-gold-line'

export function JobSchedulePanel({
  jobId,
  scopeOfWork,
  scheduledDate,
  canEdit,
}: {
  jobId: string
  scopeOfWork: string
  scheduledDate: string
  canEdit: boolean
}) {
  const { t } = useLocale()
  const { profile } = useAuth()
  const today = todayISO()
  const [milestones, setMilestones] = useState<JobMilestone[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<ViewMode>('timeline')
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({
    title: '',
    notes: '',
    startDate: scheduledDate || today,
    endDate: scheduledDate || today,
    status: 'not_started' as MilestoneStatus,
  })
  const startMonth = scheduledDate ? new Date(`${scheduledDate}T12:00:00`) : new Date()
  const [cursor, setCursor] = useState({
    year: startMonth.getFullYear(),
    month: startMonth.getMonth(),
  })

  async function reload() {
    setLoading(true)
    setError(null)
    try {
      setMilestones(await listJobMilestones(jobId))
    } catch (err) {
      setError(err instanceof Error ? err.message : t('schedule.loadFailed'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void reload()
    // Reload when the job changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId])

  const range = useMemo(() => {
    if (milestones.length === 0) {
      const start = scheduledDate || today
      return { start, end: addDaysISO(start, 13) }
    }
    const starts = milestones.map((item) => item.startDate)
    const ends = milestones.map((item) => item.endDate)
    return {
      start: starts.reduce((min, value) => (value < min ? value : min)),
      end: ends.reduce((max, value) => (value > max ? value : max)),
    }
  }, [milestones, scheduledDate, today])

  const spanDays = Math.max(daysBetween(range.start, range.end) + 1, 1)

  function resetForm() {
    setEditingId(null)
    setForm({
      title: '',
      notes: '',
      startDate: scheduledDate || today,
      endDate: scheduledDate || today,
      status: 'not_started',
    })
  }

  function loadMilestone(item: JobMilestone) {
    setEditingId(item.id)
    setForm({
      title: item.title,
      notes: item.notes,
      startDate: item.startDate,
      endDate: item.endDate,
      status: item.status,
    })
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canEdit) return
    setSaving(true)
    setError(null)
    try {
      if (editingId) {
        await updateJobMilestone(editingId, form)
      } else {
        await createJobMilestone(jobId, { ...form, sortOrder: milestones.length }, profile?.id ?? null)
      }
      resetForm()
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('schedule.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  async function onStatus(item: JobMilestone, status: MilestoneStatus) {
    setError(null)
    try {
      await updateJobMilestone(item.id, { status })
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('schedule.saveFailed'))
    }
  }

  async function onDelete(item: JobMilestone) {
    if (!canEdit) return
    if (!confirm(t('schedule.deleteConfirm'))) return
    setError(null)
    try {
      await deleteJobMilestone(item.id)
      if (editingId === item.id) resetForm()
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('schedule.deleteFailed'))
    }
  }

  async function pullFromScope() {
    if (!canEdit) return
    const titles = milestonesFromScope(scopeOfWork)
    if (titles.length === 0) {
      setError(t('schedule.noScope'))
      return
    }
    const existing = new Set(milestones.map((item) => item.title.trim().toLowerCase()))
    const fresh = titles.filter((title) => !existing.has(title.toLowerCase()))
    if (fresh.length === 0) {
      setError(t('schedule.scopeAlreadyAdded'))
      return
    }
    setSaving(true)
    setError(null)
    try {
      const start = scheduledDate || today
      for (const [index, title] of fresh.entries()) {
        const day = addDaysISO(start, index)
        await createJobMilestone(
          jobId,
          {
            title,
            startDate: day,
            endDate: day,
            status: 'not_started',
            sortOrder: milestones.length + index,
            source: 'scope',
          },
          profile?.id ?? null,
        )
      }
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('schedule.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  const cells = monthGrid(cursor.year, cursor.month)
  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-5">
        <SectionHeader
          title={t('schedule.title')}
          subtitle={t('schedule.subtitle')}
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={view === 'timeline' ? 'primary' : 'outline'}
                onClick={() => setView('timeline')}
              >
                <GanttChart className="h-4 w-4" />
                {t('schedule.timeline')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={view === 'calendar' ? 'primary' : 'outline'}
                onClick={() => setView('calendar')}
              >
                <CalendarDays className="h-4 w-4" />
                {t('schedule.calendar')}
              </Button>
            </div>
          }
        />

        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => void pullFromScope()}>
              {t('schedule.pullScope')}
            </Button>
          </div>
        )}

        {error && (
          <p className="rounded-md border border-rose/30 bg-rose-soft px-3 py-2 text-sm text-rose">{error}</p>
        )}

        {loading ? (
          <p className="text-sm text-ink-muted">{t('common.loading')}</p>
        ) : milestones.length === 0 ? (
          <p className="text-sm text-ink-muted">{t('schedule.empty')}</p>
        ) : view === 'timeline' ? (
          <div className="space-y-3 overflow-x-auto">
            <div className="flex justify-between text-xs text-ink-muted">
              <span>{formatShortDate(range.start)}</span>
              <span>{formatShortDate(range.end)}</span>
            </div>
            {milestones.map((item) => {
              const display = milestoneDisplayStatus(item, today)
              const offset = Math.max(daysBetween(range.start, item.startDate), 0)
              const length = Math.max(daysBetween(item.startDate, item.endDate) + 1, 1)
              return (
                <div key={item.id} className="grid gap-2 sm:grid-cols-[minmax(0,14rem)_1fr] sm:items-center">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{item.title}</p>
                    <p className="text-xs text-ink-muted">
                      {formatShortDate(item.startDate)}
                      {item.endDate !== item.startDate ? ` – ${formatShortDate(item.endDate)}` : ''}
                    </p>
                  </div>
                  <div className="relative h-8 rounded-md bg-surface">
                    <div
                      className={cn('absolute top-1.5 h-5 rounded-sm', BAR_TONE[display])}
                      style={{
                        left: `${(offset / spanDays) * 100}%`,
                        width: `${Math.max((length / spanDays) * 100, 2)}%`,
                      }}
                      title={item.title}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setCursor((current) =>
                    current.month === 0
                      ? { year: current.year - 1, month: 11 }
                      : { year: current.year, month: current.month - 1 },
                  )
                }
              >
                {t('schedule.prevMonth')}
              </Button>
              <p className="text-sm font-semibold text-ink">{monthLabel}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setCursor((current) =>
                    current.month === 11
                      ? { year: current.year + 1, month: 0 }
                      : { year: current.year, month: current.month + 1 },
                  )
                }
              >
                {t('schedule.nextMonth')}
              </Button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              {(['day.sun', 'day.mon', 'day.tue', 'day.wed', 'day.thu', 'day.fri', 'day.sat'] as const).map(
                (key) => (
                  <div key={key}>{t(key).slice(0, 2)}</div>
                ),
              )}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((iso, index) => {
                const dayItems = iso
                  ? milestones.filter((item) => item.startDate <= iso && item.endDate >= iso)
                  : []
                return (
                  <div
                    key={`${iso ?? 'empty'}-${index}`}
                    className={cn(
                      'min-h-20 rounded-md border border-border p-1 text-left',
                      iso === today && 'border-gold-line bg-teal-soft/40',
                      !iso && 'border-transparent',
                    )}
                  >
                    {iso && <p className="text-[11px] font-semibold text-ink-muted">{Number(iso.slice(8))}</p>}
                    <div className="mt-1 space-y-1">
                      {dayItems.slice(0, 3).map((item) => {
                        const display = milestoneDisplayStatus(item, today)
                        return (
                          <p
                            key={item.id}
                            className={cn('truncate rounded px-1 py-0.5 text-[10px] font-semibold', STATUS_TONE[display])}
                          >
                            {item.title}
                          </p>
                        )
                      })}
                      {dayItems.length > 3 && (
                        <p className="text-[10px] text-ink-muted">+{dayItems.length - 3}</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </Card>

      {canEdit && (
        <Card className="p-5">
          <SectionHeader
            title={editingId ? t('schedule.edit') : t('schedule.add')}
            subtitle={t('schedule.formHint')}
          />
          <form onSubmit={(e) => void onSave(e)} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold sm:col-span-2">
              {t('schedule.milestone')}
              <input
                required
                value={form.title}
                onChange={(e) => setForm((current) => ({ ...current, title: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              {t('schedule.start')}
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm((current) => ({ ...current, startDate: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              {t('schedule.end')}
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm((current) => ({ ...current, endDate: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              {t('schedule.status')}
              <select
                value={form.status}
                onChange={(e) => setForm((current) => ({ ...current, status: e.target.value as MilestoneStatus }))}
                className={fieldClass}
              >
                {MILESTONE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {t(STATUS_KEYS[status])}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              {t('schedule.notes')}
              <textarea
                value={form.notes}
                onChange={(e) => setForm((current) => ({ ...current, notes: e.target.value }))}
                className="mt-1.5 min-h-[72px] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-gold-line"
              />
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                <Plus className="h-4 w-4" />
                {saving ? t('common.saving') : editingId ? t('common.save') : t('schedule.add')}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" onClick={resetForm}>
                  {t('common.cancel')}
                </Button>
              )}
            </div>
          </form>
        </Card>
      )}

      {!loading && milestones.length > 0 && (
        <Card className="divide-y divide-border">
          {milestones.map((item) => {
            const display = milestoneDisplayStatus(item, today)
            return (
              <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{item.title}</p>
                  <p className="text-xs text-ink-muted">
                    {formatShortDate(item.startDate)}
                    {item.endDate !== item.startDate ? ` – ${formatShortDate(item.endDate)}` : ''}
                    {item.source === 'scope' ? ` · ${t('schedule.fromScope')}` : ''}
                  </p>
                  {item.notes && <p className="mt-1 text-sm text-ink-muted">{item.notes}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide',
                      STATUS_TONE[display],
                    )}
                  >
                    {t(STATUS_KEYS[display])}
                  </span>
                  <select
                    value={item.status}
                    onChange={(e) => void onStatus(item, e.target.value as MilestoneStatus)}
                    className="h-9 rounded-md border border-border bg-surface px-2 text-xs font-semibold"
                    aria-label={t('schedule.status')}
                  >
                    {MILESTONE_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {t(STATUS_KEYS[status])}
                      </option>
                    ))}
                  </select>
                  {canEdit && (
                    <>
                      <Button type="button" size="sm" variant="outline" onClick={() => loadMilestone(item)}>
                        {t('common.edit')}
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => void onDelete(item)}>
                        {t('common.delete')}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </Card>
      )}
    </div>
  )
}
