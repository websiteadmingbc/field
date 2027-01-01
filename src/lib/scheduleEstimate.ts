import { addDaysISO, daysBetween, milestonesFromScope } from './scheduleScope'

export type SchedulePhasePlan = {
  category: string
  title: string
  notes: string
  startDate: string
  endDate: string
}

type ScopePhase = {
  category: string
  title: string
  detail: string
}

const WEIGHT_RULES: Array<{ match: RegExp; days: number; overlap: number }> = [
  { match: /permit|drawing|plan|design|engineering/i, days: 10, overlap: 0.45 },
  { match: /demo|demolition|site prep|abatement/i, days: 6, overlap: 0.2 },
  { match: /foundation|footing|concrete|slab/i, days: 10, overlap: 0.15 },
  { match: /fram|structure|steel/i, days: 12, overlap: 0.2 },
  { match: /roof/i, days: 6, overlap: 0.25 },
  { match: /window|door|siding|stucco|exterior/i, days: 8, overlap: 0.3 },
  { match: /plumb/i, days: 7, overlap: 0.55 },
  { match: /electric/i, days: 7, overlap: 0.55 },
  { match: /hvac|mechanical/i, days: 6, overlap: 0.5 },
  { match: /insulat/i, days: 3, overlap: 0.2 },
  { match: /drywall|sheetrock|tape/i, days: 7, overlap: 0.15 },
  { match: /cabinet|counter|tile|floor|paint|finish|trim/i, days: 10, overlap: 0.25 },
  { match: /inspect|punch|closeout|clean/i, days: 4, overlap: 0.1 },
  { match: /remodel|addition|bathroom|kitchen/i, days: 14, overlap: 0.2 },
]

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .replace(/\bAnd\b/g, '&')
}

function phaseRules(text: string): { days: number; overlap: number } {
  for (const rule of WEIGHT_RULES) {
    if (rule.match.test(text)) return { days: rule.days, overlap: rule.overlap }
  }
  return { days: 6, overlap: 0.2 }
}

export function parseScopePhases(scope: string): ScopePhase[] {
  const lines = scope
    .split(/\r?\n+/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((line) => line.length > 1)

  const phases: ScopePhase[] = []
  for (const line of lines) {
    const header = line.match(/^([A-Za-z][A-Za-z0-9 /&+-]{1,40}):\s+(.+)$/)
    if (header && header[1].trim().length <= 36) {
      const category = titleCase(header[1].trim())
      phases.push({
        category,
        title: category,
        detail: header[2].replace(/[.;]+$/, '').trim(),
      })
      continue
    }
    const title = line.replace(/[.;]+$/, '').slice(0, 80)
    phases.push({ category: title, title, detail: '' })
  }

  if (phases.length > 0) return phases.slice(0, 12)

  return milestonesFromScope(scope)
    .slice(0, 12)
    .map((title) => ({ category: title, title, detail: '' }))
}

function clampDate(value: string, min: string, max: string): string {
  if (value < min) return min
  if (value > max) return max
  return value
}

export function inclusiveDays(start: string, end: string): number {
  return Math.max(daysBetween(start, end) + 1, 1)
}

export function estimateScheduleLocally(input: {
  scope: string
  startDate: string
  endDate: string
}): SchedulePhasePlan[] {
  const phases = parseScopePhases(input.scope)
  if (phases.length === 0) return []

  const windowDays = inclusiveDays(input.startDate, input.endDate)
  const rules = phases.map((phase) => phaseRules(`${phase.title} ${phase.detail}`))
  const minDays = windowDays < phases.length * 2 ? 1 : 2
  const lengths = rules.map((rule) => Math.max(minDays, rule.days))
  const overlapDays = lengths.map((length, index) =>
    index === lengths.length - 1 ? 0 : Math.min(length - 1, Math.round(length * rules[index].overlap)),
  )
  const exclusive = lengths.map((length, index) => Math.max(1, length - overlapDays[index]))
  const totalExclusive = exclusive.reduce((sum, value) => sum + value, 0)
  const scale = windowDays / Math.max(totalExclusive, 1)

  let consumed = 0
  return phases.map((phase, index) => {
    const startOffset = Math.round((consumed / totalExclusive) * Math.max(windowDays - 1, 0))
    const scaledLength = Math.max(minDays, Math.round(lengths[index] * scale))
    const startDate = addDaysISO(input.startDate, Math.min(startOffset, windowDays - 1))
    let endDate =
      index === phases.length - 1
        ? input.endDate
        : addDaysISO(startDate, Math.min(scaledLength, windowDays) - 1)
    endDate = clampDate(endDate, startDate, input.endDate)
    consumed += exclusive[index]
    const days = inclusiveDays(startDate, endDate)
    return {
      category: phase.category,
      title: phase.title,
      notes: phase.detail
        ? `${phase.detail} · about ${days} day${days === 1 ? '' : 's'}`
        : `Baseline estimate of about ${days} day${days === 1 ? '' : 's'}`,
      startDate,
      endDate,
    }
  })
}

export function normalizePhasePlans(
  phases: SchedulePhasePlan[],
  startDate: string,
  endDate: string,
): SchedulePhasePlan[] {
  return phases
    .map((phase) => {
      const title = phase.title.trim()
      if (!title) return null
      const start = clampDate(phase.startDate, startDate, endDate)
      const end = clampDate(phase.endDate < start ? start : phase.endDate, start, endDate)
      return {
        category: (phase.category || title).trim().slice(0, 80),
        title: title.slice(0, 160),
        notes: (phase.notes || '').trim().slice(0, 400),
        startDate: start,
        endDate: end,
      }
    })
    .filter((phase): phase is SchedulePhasePlan => Boolean(phase))
}
