import type {
  JobMilestone,
  JobMilestoneInput,
  MilestoneSource,
  MilestoneStatus,
} from '../../types/schedule'
import {
  estimateScheduleLocally,
  normalizePhasePlans,
  type SchedulePhasePlan,
} from '../scheduleEstimate'
import { uid } from '../utils'
import { getSupabase, isSupabaseConfigured } from './client'

const DEMO_KEY = 'britton-field-job-schedule'

type MilestoneRow = {
  id: string
  project_id: string
  title: string
  category?: string | null
  notes: string
  start_date: string
  end_date: string
  status: string
  sort_order: number
  source: string
  created_by: string | null
  created_at: string
  updated_at: string
}

function isStatus(value: string): value is MilestoneStatus {
  return value === 'not_started' || value === 'in_progress' || value === 'completed' || value === 'on_hold'
}

function isSource(value: string): value is MilestoneSource {
  return value === 'manual' || value === 'scope' || value === 'ai'
}

function mapRow(row: MilestoneRow): JobMilestone {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    category: row.category?.trim() || row.title,
    notes: row.notes ?? '',
    startDate: row.start_date,
    endDate: row.end_date,
    status: isStatus(row.status) ? row.status : 'not_started',
    sortOrder: row.sort_order,
    source: isSource(row.source) ? row.source : 'manual',
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function loadDemo(): JobMilestone[] {
  try {
    const raw = localStorage.getItem(DEMO_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as JobMilestone[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveDemo(rows: JobMilestone[]): void {
  localStorage.setItem(DEMO_KEY, JSON.stringify(rows))
}

function sortMilestones(rows: JobMilestone[]): JobMilestone[] {
  return rows.slice().sort((a, b) => {
    const byDate = a.startDate.localeCompare(b.startDate)
    if (byDate !== 0) return byDate
    return a.sortOrder - b.sortOrder || a.title.localeCompare(b.title)
  })
}

export async function listJobMilestones(projectId: string): Promise<JobMilestone[]> {
  if (!isSupabaseConfigured()) {
    return sortMilestones(
      loadDemo()
        .filter((row) => row.projectId === projectId)
        .map((row) => ({ ...row, category: row.category?.trim() || row.title })),
    )
  }
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { data, error } = await supabase
    .from('job_schedule_milestones')
    .select('*')
    .eq('project_id', projectId)
    .order('start_date', { ascending: true })
    .order('sort_order', { ascending: true })
  if (error) throw error
  return ((data ?? []) as MilestoneRow[]).map(mapRow)
}

export async function createJobMilestone(
  projectId: string,
  input: JobMilestoneInput,
  createdBy: string | null,
): Promise<JobMilestone> {
  const title = input.title.trim()
  if (!title) throw new Error('Enter a milestone title.')
  if (input.endDate < input.startDate) throw new Error('End date must be on or after the start date.')

  if (!isSupabaseConfigured()) {
    const now = new Date().toISOString()
    const row: JobMilestone = {
      id: uid('ms'),
      projectId,
      title,
      category: input.category?.trim() || title,
      notes: input.notes?.trim() ?? '',
      startDate: input.startDate,
      endDate: input.endDate,
      status: input.status ?? 'not_started',
      sortOrder: input.sortOrder ?? 0,
      source: input.source ?? 'manual',
      createdBy,
      createdAt: now,
      updatedAt: now,
    }
    saveDemo([...loadDemo(), row])
    return row
  }

  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { data, error } = await supabase
    .from('job_schedule_milestones')
    .insert({
      project_id: projectId,
      title,
      category: input.category?.trim() || title,
      notes: input.notes?.trim() ?? '',
      start_date: input.startDate,
      end_date: input.endDate,
      status: input.status ?? 'not_started',
      sort_order: input.sortOrder ?? 0,
      source: input.source ?? 'manual',
      created_by: createdBy,
    })
    .select('*')
    .single()
  if (error) throw error
  return mapRow(data as MilestoneRow)
}

export async function updateJobMilestone(
  id: string,
  patch: Partial<JobMilestoneInput>,
): Promise<JobMilestone> {
  if (patch.title !== undefined && !patch.title.trim()) throw new Error('Enter a milestone title.')
  if (patch.startDate && patch.endDate && patch.endDate < patch.startDate) {
    throw new Error('End date must be on or after the start date.')
  }

  if (!isSupabaseConfigured()) {
    const rows = loadDemo()
    const index = rows.findIndex((row) => row.id === id)
    if (index < 0) throw new Error('Milestone not found')
    const current = rows[index]
    const next: JobMilestone = {
      ...current,
      title: patch.title?.trim() ?? current.title,
      category: patch.category !== undefined ? patch.category.trim() || current.title : current.category,
      notes: patch.notes !== undefined ? patch.notes.trim() : current.notes,
      startDate: patch.startDate ?? current.startDate,
      endDate: patch.endDate ?? current.endDate,
      status: patch.status ?? current.status,
      sortOrder: patch.sortOrder ?? current.sortOrder,
      source: patch.source ?? current.source,
      updatedAt: new Date().toISOString(),
    }
    if (next.endDate < next.startDate) throw new Error('End date must be on or after the start date.')
    rows[index] = next
    saveDemo(rows)
    return next
  }

  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const update: Record<string, unknown> = {}
  if (patch.title !== undefined) update.title = patch.title.trim()
  if (patch.category !== undefined) update.category = patch.category.trim()
  if (patch.notes !== undefined) update.notes = patch.notes.trim()
  if (patch.startDate !== undefined) update.start_date = patch.startDate
  if (patch.endDate !== undefined) update.end_date = patch.endDate
  if (patch.status !== undefined) update.status = patch.status
  if (patch.sortOrder !== undefined) update.sort_order = patch.sortOrder
  if (patch.source !== undefined) update.source = patch.source
  const { data, error } = await supabase
    .from('job_schedule_milestones')
    .update(update)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return mapRow(data as MilestoneRow)
}

export async function deleteJobMilestone(id: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    saveDemo(loadDemo().filter((row) => row.id !== id))
    return
  }
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { error } = await supabase.from('job_schedule_milestones').delete().eq('id', id)
  if (error) throw error
}

export async function deleteJobMilestones(projectId: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    saveDemo(loadDemo().filter((row) => row.projectId !== projectId))
    return
  }
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { error } = await supabase.from('job_schedule_milestones').delete().eq('project_id', projectId)
  if (error) throw error
}

export async function getProjectScheduleWindow(
  projectId: string,
): Promise<{ startDate: string | null; endDate: string | null }> {
  if (!isSupabaseConfigured()) {
    try {
      const raw = localStorage.getItem(`britton-field-schedule-window:${projectId}`)
      if (!raw) return { startDate: null, endDate: null }
      const parsed = JSON.parse(raw) as { startDate?: string; endDate?: string }
      return { startDate: parsed.startDate ?? null, endDate: parsed.endDate ?? null }
    } catch {
      return { startDate: null, endDate: null }
    }
  }
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { data, error } = await supabase
    .from('projects')
    .select('schedule_start_date, schedule_end_date')
    .eq('id', projectId)
    .maybeSingle()
  if (error) throw error
  return {
    startDate: data?.schedule_start_date ?? null,
    endDate: data?.schedule_end_date ?? null,
  }
}

export async function setProjectScheduleWindow(
  projectId: string,
  startDate: string,
  endDate: string,
): Promise<void> {
  if (endDate < startDate) throw new Error('Finish date must be on or after the start date.')
  if (!isSupabaseConfigured()) {
    localStorage.setItem(
      `britton-field-schedule-window:${projectId}`,
      JSON.stringify({ startDate, endDate }),
    )
    return
  }
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { error } = await supabase
    .from('projects')
    .update({ schedule_start_date: startDate, schedule_end_date: endDate })
    .eq('id', projectId)
  if (error) throw error
}

export async function estimateJobSchedule(input: {
  scope: string
  startDate: string
  endDate: string
  jobName?: string
  jobType?: string
}): Promise<{ phases: SchedulePhasePlan[]; source: 'ai' | 'local'; note: string | null }> {
  const local = () => ({
    phases: estimateScheduleLocally(input),
    source: 'local' as const,
    note: 'Used a local baseline because the AI estimate was unavailable.',
  })

  if (!isSupabaseConfigured()) return local()

  const supabase = getSupabase()
  if (!supabase) return local()

  try {
    const { data, error } = await supabase.functions.invoke('estimate-job-schedule', {
      body: {
        scope: input.scope,
        startDate: input.startDate,
        endDate: input.endDate,
        jobName: input.jobName ?? '',
        jobType: input.jobType ?? '',
      },
    })
    if (error || data?.error) return local()
    const phases = normalizePhasePlans(
      Array.isArray(data?.phases) ? data.phases : [],
      input.startDate,
      input.endDate,
    )
    if (phases.length === 0) return local()
    return { phases, source: 'ai', note: null }
  } catch {
    return local()
  }
}
