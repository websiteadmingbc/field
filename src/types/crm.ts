export const CRM_STAGES = [
  'new',
  'contacted',
  'site_visit',
  'estimating',
  'proposal_sent',
  'won',
  'lost',
] as const

export type CrmStage = (typeof CRM_STAGES)[number]

export const CRM_STAGE_LABELS: Record<CrmStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  site_visit: 'Site visit',
  estimating: 'Estimating',
  proposal_sent: 'Proposal sent',
  won: 'Won',
  lost: 'Lost',
}

export const CRM_ACTIVITY_KINDS = ['note', 'call', 'email', 'visit', 'follow_up', 'estimate'] as const
export type CrmActivityKind = (typeof CRM_ACTIVITY_KINDS)[number]

export const CRM_ACTIVITY_LABELS: Record<CrmActivityKind, string> = {
  note: 'Note',
  call: 'Call',
  email: 'Email',
  visit: 'Site visit',
  follow_up: 'Follow-up',
  estimate: 'Estimate',
}

export interface CrmLead {
  id: string
  projectId: string
  stage: CrmStage
  assignedTo: string | null
  source: string
  nextFollowUpAt: string | null
  followUpNote: string
  micrositeUrl: string
  micrositeSlug: string
  micrositeHeadline: string
  micrositeSummary: string
  micrositeNotes: string
  micrositePublished: boolean
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export interface CrmActivity {
  id: string
  leadId: string
  authorId: string | null
  kind: CrmActivityKind
  body: string
  createdAt: string
}

export interface CrmLeadPatch {
  stage?: CrmStage
  assignedTo?: string | null
  source?: string
  nextFollowUpAt?: string | null
  followUpNote?: string
  micrositeUrl?: string
  micrositeSlug?: string
  micrositeHeadline?: string
  micrositeSummary?: string
  micrositeNotes?: string
  micrositePublished?: boolean
}

export interface CreateCrmProspectInput {
  name: string
  client: string
  jobType: string
  address: string
  city: string
  state: string
  zip: string
  contactName: string
  contactPhone: string
  contactEmail: string
  source: string
  assignedTo: string | null
}
