import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { addDaysISO, daysBetween } from '../../lib/scheduleScope'
import { inclusiveDays } from '../../lib/scheduleEstimate'
import { cn, formatShortDate } from '../../lib/utils'
import {
  milestoneDisplayStatus,
  type JobMilestone,
  type MilestoneDisplayStatus,
} from '../../types/schedule'

const BAR_TONE: Record<MilestoneDisplayStatus, string> = {
  not_started: 'bg-charcoal-light',
  in_progress: 'bg-teal-fill',
  completed: 'bg-emerald',
  on_hold: 'bg-amber',
  overdue: 'bg-rose',
}

type DragMode = 'move' | 'start' | 'end'

type DragState = {
  id: string
  mode: DragMode
  originX: number
  startDate: string
  endDate: string
}

function monthBands(start: string, end: string): Array<{ label: string; days: number }> {
  const bands: Array<{ label: string; days: number }> = []
  let cursor = start
  while (cursor <= end) {
    const date = new Date(`${cursor}T12:00:00`)
    const label = date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
    const last = bands[bands.length - 1]
    if (last && last.label === label) last.days += 1
    else bands.push({ label, days: 1 })
    cursor = addDaysISO(cursor, 1)
  }
  return bands
}

function tickEvery(span: number): number {
  if (span <= 21) return 1
  if (span <= 60) return 7
  if (span <= 120) return 14
  return 28
}

export function ScheduleRoadmap({
  milestones,
  rangeStart,
  rangeEnd,
  today,
  canEdit,
  selectedId,
  onSelect,
  onChangeDates,
  labels,
}: {
  milestones: JobMilestone[]
  rangeStart: string
  rangeEnd: string
  today: string
  canEdit: boolean
  selectedId: string | null
  onSelect: (id: string) => void
  onChangeDates: (id: string, startDate: string, endDate: string) => void
  labels: {
    days: string
    day: string
    shorter: string
    longer: string
    overlaps: string
  }
}) {
  const chartRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const [preview, setPreview] = useState<Record<string, { startDate: string; endDate: string }>>({})

  const span = Math.max(daysBetween(rangeStart, rangeEnd) + 1, 1)
  const dayWidth = span <= 21 ? 28 : span <= 60 ? 16 : span <= 120 ? 10 : 7
  const chartWidth = Math.max(span * dayWidth, 560)
  const bands = useMemo(() => monthBands(rangeStart, rangeEnd), [rangeStart, rangeEnd])
  const step = tickEvery(span)
  const todayOffset = today >= rangeStart && today <= rangeEnd ? daysBetween(rangeStart, today) : null

  function datesFor(item: JobMilestone) {
    return preview[item.id] ?? { startDate: item.startDate, endDate: item.endDate }
  }

  function applyDrag(state: DragState, clientX: number) {
    const delta = Math.round((clientX - state.originX) / dayWidth)
    if (state.mode === 'move') {
      return {
        startDate: addDaysISO(state.startDate, delta),
        endDate: addDaysISO(state.endDate, delta),
      }
    }
    if (state.mode === 'start') {
      const startDate = addDaysISO(state.startDate, delta)
      return {
        startDate: startDate > state.endDate ? state.endDate : startDate,
        endDate: state.endDate,
      }
    }
    const endDate = addDaysISO(state.endDate, delta)
    return {
      startDate: state.startDate,
      endDate: endDate < state.startDate ? state.startDate : endDate,
    }
  }

  function onPointerDown(event: PointerEvent<HTMLElement>, item: JobMilestone, mode: DragMode) {
    if (!canEdit) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      id: item.id,
      mode,
      originX: event.clientX,
      startDate: item.startDate,
      endDate: item.endDate,
    }
    onSelect(item.id)
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const drag = dragRef.current
    if (!drag) return
    const next = applyDrag(drag, event.clientX)
    setPreview((current) => ({ ...current, [drag.id]: next }))
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    const drag = dragRef.current
    if (!drag) return
    const next = applyDrag(drag, event.clientX)
    dragRef.current = null
    setPreview((current) => {
      const copy = { ...current }
      delete copy[drag.id]
      return copy
    })
    if (next.startDate !== drag.startDate || next.endDate !== drag.endDate) {
      onChangeDates(drag.id, next.startDate, next.endDate)
    }
  }

  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <div className="min-w-full" style={{ width: chartWidth + 248 }}>
        <div className="grid grid-cols-[248px_1fr] border-b border-border bg-surface">
          <div className="sticky left-0 z-10 border-r border-border bg-surface px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            Roadmap
          </div>
          <div className="relative" style={{ width: chartWidth }}>
            <div className="flex h-7 border-b border-border/70">
              {bands.map((band) => (
                <div
                  key={band.label}
                  className="truncate border-r border-border/60 px-2 text-[11px] font-semibold text-ink"
                  style={{ width: band.days * dayWidth }}
                >
                  {band.label}
                </div>
              ))}
            </div>
            <div className="relative h-6">
              {Array.from({ length: span }, (_, index) => index)
                .filter((index) => index % step === 0 || index === span - 1)
                .map((index) => {
                  const iso = addDaysISO(rangeStart, index)
                  return (
                    <span
                      key={iso}
                      className="absolute top-1 text-[10px] text-ink-muted"
                      style={{ left: index * dayWidth + 2 }}
                    >
                      {formatShortDate(iso)}
                    </span>
                  )
                })}
            </div>
          </div>
        </div>

        {milestones.map((item, index) => {
          const dates = datesFor(item)
          const display = milestoneDisplayStatus({ ...item, endDate: dates.endDate }, today)
          const offset = daysBetween(rangeStart, dates.startDate)
          const length = inclusiveDays(dates.startDate, dates.endDate)
          const previous = index > 0 ? datesFor(milestones[index - 1]) : null
          const overlaps = Boolean(previous && dates.startDate <= previous.endDate)
          const selected = selectedId === item.id
          return (
            <div
              key={item.id}
              className={cn(
                'grid grid-cols-[248px_1fr] border-b border-border last:border-b-0',
                selected && 'bg-teal-soft/30',
              )}
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => onSelect(item.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') onSelect(item.id)
                }}
                className="sticky left-0 z-10 border-r border-border bg-surface-raised px-3 py-2 text-left"
              >
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-teal">{item.category}</p>
                <p className="line-clamp-2 text-sm font-semibold text-ink">{item.title}</p>
                <div className="mt-1 flex items-center gap-1.5">
                  {canEdit && (
                    <button
                      type="button"
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-border text-xs font-semibold"
                      aria-label={labels.shorter}
                      onClick={(event) => {
                        event.stopPropagation()
                        if (item.endDate <= item.startDate) return
                        onChangeDates(item.id, item.startDate, addDaysISO(item.endDate, -1))
                      }}
                    >
                      −
                    </button>
                  )}
                  <span className="text-[11px] font-semibold text-ink-muted">
                    {inclusiveDays(item.startDate, item.endDate)}{' '}
                    {inclusiveDays(item.startDate, item.endDate) === 1 ? labels.day : labels.days}
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-border text-xs font-semibold"
                      aria-label={labels.longer}
                      onClick={(event) => {
                        event.stopPropagation()
                        onChangeDates(item.id, item.startDate, addDaysISO(item.endDate, 1))
                      }}
                    >
                      +
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {formatShortDate(dates.startDate)} – {formatShortDate(dates.endDate)}
                  {overlaps ? ` · ${labels.overlaps}` : ''}
                </p>
              </div>
              <div
                ref={index === 0 ? chartRef : undefined}
                className="relative h-[72px] bg-surface"
                style={{ width: chartWidth }}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                {Array.from({ length: span }, (_, tick) => tick)
                  .filter((tick) => tick % step === 0)
                  .map((tick) => (
                    <div
                      key={tick}
                      className="absolute inset-y-0 border-l border-border/50"
                      style={{ left: tick * dayWidth }}
                    />
                  ))}
                {todayOffset !== null && (
                  <div
                    className="absolute inset-y-0 z-10 w-px bg-gold-line"
                    style={{ left: todayOffset * dayWidth + dayWidth / 2 }}
                  />
                )}
                <div
                  className={cn(
                    'absolute top-5 flex h-8 items-center rounded-sm px-2 text-[11px] font-semibold text-white shadow-sm',
                    BAR_TONE[display],
                    canEdit && 'cursor-grab touch-none active:cursor-grabbing',
                    selected && 'ring-2 ring-gold-line',
                  )}
                  style={{
                    left: Math.max(offset, 0) * dayWidth,
                    width: Math.max(length * dayWidth - 2, 10),
                  }}
                  title={`${item.title}: ${dates.startDate} – ${dates.endDate}`}
                  onPointerDown={(event) => onPointerDown(event, item, 'move')}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                  onClick={() => onSelect(item.id)}
                >
                  {canEdit && (
                    <span
                      className="absolute inset-y-0 left-0 w-2 cursor-ew-resize"
                      onPointerDown={(event) => onPointerDown(event, item, 'start')}
                    />
                  )}
                  <span className="truncate">
                    {length * dayWidth > 72 ? item.title : `${length}d`}
                  </span>
                  {canEdit && (
                    <span
                      className="absolute inset-y-0 right-0 w-2 cursor-ew-resize"
                      onPointerDown={(event) => onPointerDown(event, item, 'end')}
                    />
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
