import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, GanttChart, Plus } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLocale } from '../../context/LocaleContext'
import { addDaysISO, monthGrid } from '../../lib/scheduleScope'
import { inclusiveDays } from '../../lib/scheduleEstimate'
import {
  createJobMilestone,
  deleteJobMilestone,
  deleteJobMilestones,
  estimateJobSchedule,
  getProjectScheduleWindow,
  listJobMilestones,
  setProjectScheduleWindow,
  updateJobMilestone,
} from '../../lib/supabase/schedule'
import { cn, todayISO } from '../../lib/utils'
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
import { ScheduleRoadmap } from './ScheduleRoadmap'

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

const fieldClass =
  'mt-1.5 h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink outline-none focus:border-gold-line'

export function JobSchedulePanel({
  jobId,
  jobName,
  jobType,
  scopeOfWork,
  scheduledDate,
  canEdit,
}: {
  jobId: string
  jobName?: string
  jobType?: string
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
  const [notice, setNotice] = useState<string | null>(null)
  const [view, setView] = useState<ViewMode>('timeline')
  const [saving, setSaving] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [startDate, setStartDate] = useState(scheduledDate || today)
  const [finishDate, setFinishDate] = useState('')
  const [form, setForm] = useState({
    title: '',
    category: '',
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
      const [rows, window] = await Promise.all([
        listJobMilestones(jobId),
        getProjectScheduleWindow(jobId).catch(() => ({ startDate: null, endDate: null })),
      ])
      setMilestones(rows)
      const nextStart = window.startDate || scheduledDate || today
      const nextEnd =
        window.endDate ||
        (rows.length > 0 ? rows.reduce((max, row) => (row.endDate > max ? row.endDate : max), rows[0].endDate) : '')
      setStartDate(nextStart)
      setFinishDate(nextEnd)
      setSelectedId((current) => (current && rows.some((row) => row.id === current) ? current : rows[0]?.id ?? null))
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
    const starts = [startDate, ...milestones.map((item) => item.startDate)].filter(Boolean)
    const ends = [finishDate, ...milestones.map((item) => item.endDate)].filter(Boolean)
    const start = starts.reduce((min, value) => (value < min ? value : min), startDate || today)
    const end = ends.length
      ? ends.reduce((max, value) => (value > max ? value : max))
      : addDaysISO(start, 27)
    return { start, end: end < start ? start : end }
  }, [milestones, startDate, finishDate, today])

  const selected = milestones.find((item) => item.id === selectedId) ?? null

  function resetForm() {
    setForm({
      title: '',
      category: '',
      notes: '',
      startDate: startDate || today,
      endDate: startDate || today,
      status: 'not_started',
    })
  }

  async function persistWindow(nextStart: string, nextEnd: string) {
    if (!nextStart || !nextEnd) return
    if (nextEnd < nextStart) throw new Error(t('schedule.endBeforeStart'))
    await setProjectScheduleWindow(jobId, nextStart, nextEnd)
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!canEdit) return
    setSaving(true)
    setError(null)
    try {
      const created = await createJobMilestone(
        jobId,
        { ...form, category: form.category || form.title, sortOrder: milestones.length },
        profile?.id ?? null,
      )
      resetForm()
      await reload()
      setSelectedId(created.id)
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

  async function onChangeDates(id: string, nextStart: string, nextEnd: string) {
    setError(null)
    try {
      await updateJobMilestone(id, { startDate: nextStart, endDate: nextEnd })
      setMilestones((current) =>
        current.map((item) => (item.id === id ? { ...item, startDate: nextStart, endDate: nextEnd } : item)),
      )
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
      if (selectedId === item.id) setSelectedId(null)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('schedule.deleteFailed'))
    }
  }

  async function estimateBaseline() {
    if (!canEdit) return
    if (!scopeOfWork.trim()) {
      setError(t('schedule.noScope'))
      return
    }
    if (!startDate || !finishDate) {
      setError(t('schedule.windowRequired'))
      return
    }
    if (finishDate < startDate) {
      setError(t('schedule.endBeforeStart'))
      return
    }
    if (milestones.length > 0 && !confirm(t('schedule.replaceConfirm'))) return

    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await persistWindow(startDate, finishDate)
      const estimate = await estimateJobSchedule({
        scope: scopeOfWork,
        startDate,
        endDate: finishDate,
        jobName,
        jobType,
      })
      if (estimate.phases.length === 0) throw new Error(t('schedule.noScope'))
      if (milestones.length > 0) await deleteJobMilestones(jobId)
      for (const [index, phase] of estimate.phases.entries()) {
        await createJobMilestone(
          jobId,
          {
            title: phase.title,
            category: phase.category,
            notes: phase.notes,
            startDate: phase.startDate,
            endDate: phase.endDate,
            status: 'not_started',
            sortOrder: index,
            source: estimate.source === 'ai' ? 'ai' : 'scope',
          },
          profile?.id ?? null,
        )
      }
      setNotice(estimate.source === 'ai' ? t('schedule.baselineAi') : t('schedule.baselineLocal'))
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
          <div className="grid gap-3 rounded-md border border-border bg-surface p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="text-sm font-semibold">
              {t('schedule.startDate')}
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              {t('schedule.finishDate')}
              <input
                type="date"
                value={finishDate}
                onChange={(e) => setFinishDate(e.target.value)}
                className={fieldClass}
              />
            </label>
            <Button type="button" disabled={saving} onClick={() => void estimateBaseline()}>
              {saving ? t('schedule.estimating') : t('schedule.pullScope')}
            </Button>
            <p className="text-xs text-ink-muted sm:col-span-3">{t('schedule.estimateHint')}</p>
          </div>
        )}

        {error && (
          <p className="rounded-md border border-rose/30 bg-rose-soft px-3 py-2 text-sm text-rose">{error}</p>
        )}
        {notice && (
          <p className="rounded-md border border-gold-line/40 bg-teal-soft px-3 py-2 text-sm text-ink">{notice}</p>
        )}

        {loading ? (
          <p className="text-sm text-ink-muted">{t('common.loading')}</p>
        ) : milestones.length === 0 ? (
          <p className="text-sm text-ink-muted">{t('schedule.empty')}</p>
        ) : view === 'timeline' ? (
          <div className="space-y-2">
            <p className="text-xs text-ink-muted">{t('schedule.dragHint')}</p>
            <ScheduleRoadmap
              milestones={milestones}
              rangeStart={range.start}
              rangeEnd={range.end}
              today={today}
              canEdit={canEdit}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onChangeDates={(id, nextStart, nextEnd) => void onChangeDates(id, nextStart, nextEnd)}
              labels={{
                days: t('schedule.days'),
                day: t('schedule.day'),
                shorter: t('schedule.shorter'),
                longer: t('schedule.longer'),
                overlaps: t('schedule.overlaps'),
              }}
            />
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
                            {item.category || item.title}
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

      {selected && (
        <Card className="space-y-3 p-5">
          <SectionHeader
            title={selected.title}
            subtitle={`${selected.category} · ${inclusiveDays(selected.startDate, selected.endDate)} ${
              inclusiveDays(selected.startDate, selected.endDate) === 1 ? t('schedule.day') : t('schedule.days')
            }`}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {canEdit && (
              <>
                <label className="text-sm font-semibold">
                  {t('schedule.start')}
                  <input
                    type="date"
                    value={selected.startDate}
                    onChange={(e) => void onChangeDates(selected.id, e.target.value, selected.endDate)}
                    className={fieldClass}
                  />
                </label>
                <label className="text-sm font-semibold">
                  {t('schedule.end')}
                  <input
                    type="date"
                    value={selected.endDate}
                    onChange={(e) => void onChangeDates(selected.id, selected.startDate, e.target.value)}
                    className={fieldClass}
                  />
                </label>
              </>
            )}
            <label className="text-sm font-semibold">
              {t('schedule.status')}
              <select
                value={selected.status}
                onChange={(e) => void onStatus(selected, e.target.value as MilestoneStatus)}
                className={fieldClass}
              >
                {MILESTONE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {t(STATUS_KEYS[status])}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <span
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide',
                  STATUS_TONE[milestoneDisplayStatus(selected, today)],
                )}
              >
                {t(STATUS_KEYS[milestoneDisplayStatus(selected, today)])}
              </span>
            </div>
          </div>
          {selected.notes && <p className="text-sm text-ink-muted">{selected.notes}</p>}
          {canEdit && (
            <Button type="button" size="sm" variant="ghost" onClick={() => void onDelete(selected)}>
              {t('common.delete')}
            </Button>
          )}
        </Card>
      )}

      {canEdit && (
        <Card className="p-5">
          <SectionHeader title={t('schedule.add')} subtitle={t('schedule.formHint')} />
          <form onSubmit={(e) => void onSave(e)} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              {t('schedule.category')}
              <input
                value={form.category}
                onChange={(e) => setForm((current) => ({ ...current, category: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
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
            <label className="text-sm font-semibold sm:col-span-2">
              {t('schedule.notes')}
              <textarea
                value={form.notes}
                onChange={(e) => setForm((current) => ({ ...current, notes: e.target.value }))}
                className="mt-1.5 min-h-[72px] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-gold-line"
              />
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={saving}>
                <Plus className="h-4 w-4" />
                {saving ? t('common.saving') : t('schedule.add')}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
