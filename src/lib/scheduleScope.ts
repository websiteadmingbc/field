/** Split a job scope of work into milestone titles. */
export function milestonesFromScope(scope: string): string[] {
  const text = scope.trim()
  if (!text) return []

  const lines = text
    .split(/\r?\n+/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((line) => line.length > 1)

  const parts =
    lines.length > 1
      ? lines
      : text
          .split(/(?<=[.;])\s+/)
          .map((part) => part.replace(/[.;]+$/, '').trim())
          .filter((part) => part.length > 2)

  const seen = new Set<string>()
  const titles: string[] = []
  for (const part of parts) {
    const title = part.slice(0, 160)
    const key = title.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    titles.push(title)
  }
  return titles
}

export function addDaysISO(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

export function monthGrid(year: number, monthIndex: number): Array<string | null> {
  const first = new Date(year, monthIndex, 1)
  const startPad = first.getDay()
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const cells: Array<string | null> = []
  for (let i = 0; i < startPad; i += 1) cells.push(null)
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    cells.push(iso)
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

export function daysBetween(start: string, end: string): number {
  const a = new Date(`${start}T12:00:00`).getTime()
  const b = new Date(`${end}T12:00:00`).getTime()
  return Math.round((b - a) / 86400000)
}
