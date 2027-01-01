export type MilestoneStatus = 'not_started' | 'in_progress' | 'completed' | 'on_hold'
export type MilestoneSource = 'manual' | 'scope' | 'ai'
export type MilestoneDisplayStatus = MilestoneStatus | 'overdue'

export type JobMilestone = {
  id: string
  projectId: string
  title: string
  category: string
  notes: string
  startDate: string
  endDate: string
  status: MilestoneStatus
  sortOrder: number
  source: MilestoneSource
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export type JobMilestoneInput = {
  title: string
  category?: string
  notes?: string
  startDate: string
  endDate: string
  status?: MilestoneStatus
  sortOrder?: number
  source?: MilestoneSource
}

export const MILESTONE_STATUSES: MilestoneStatus[] = [
  'not_started',
  'in_progress',
  'completed',
  'on_hold',
]

export function milestoneDisplayStatus(
  milestone: Pick<JobMilestone, 'status' | 'endDate'>,
  today: string,
): MilestoneDisplayStatus {
  if (milestone.status === 'completed' || milestone.status === 'on_hold') return milestone.status
  if (milestone.endDate < today) return 'overdue'
  return milestone.status
}
