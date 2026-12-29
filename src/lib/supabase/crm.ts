import type { Job } from '../../types'
import type {
  CreateCrmProspectInput,
  CrmActivity,
  CrmActivityKind,
  CrmLead,
  CrmLeadPatch,
  CrmStage,
} from '../../types/crm'
import { CRM_ACTIVITY_KINDS, CRM_STAGES } from '../../types/crm'
import { todayISO, uid } from '../utils'
import { getSupabase, isSupabaseConfigured } from './client'

const DEMO_KEY = 'britton-field-crm'

type LeadRow = {
  id: string
  project_id: string
  stage: string
  assigned_to: string | null
  source: string
  next_follow_up_at: string | null
  follow_up_note: string
  microsite_url: string
  microsite_slug: string
  microsite_headline: string
  microsite_summary: string
  microsite_notes: string
  microsite_published: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

type ActivityRow = {
  id: string
  lead_id: string
  author_id: string | null
  kind: string
  body: string
  created_at: string
}

type DemoStore = {
  leads: CrmLead[]
  activities: CrmActivity[]
}

function isStage(value: string): value is CrmStage {
  return (CRM_STAGES as readonly string[]).includes(value)
}

function isKind(value: string): value is CrmActivityKind {
  return (CRM_ACTIVITY_KINDS as readonly string[]).includes(value)
}

function mapLead(row: LeadRow): CrmLead {
  return {
    id: row.id,
    projectId: row.project_id,
    stage: isStage(row.stage) ? row.stage : 'new',
    assignedTo: row.assigned_to,
    source: row.source ?? '',
    nextFollowUpAt: row.next_follow_up_at,
    followUpNote: row.follow_up_note ?? '',
    micrositeUrl: row.microsite_url ?? '',
    micrositeSlug: row.microsite_slug ?? '',
    micrositeHeadline: row.microsite_headline ?? '',
    micrositeSummary: row.microsite_summary ?? '',
    micrositeNotes: row.microsite_notes ?? '',
    micrositePublished: Boolean(row.microsite_published),
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapActivity(row: ActivityRow): CrmActivity {
  return {
    id: row.id,
    leadId: row.lead_id,
    authorId: row.author_id,
    kind: isKind(row.kind) ? row.kind : 'note',
    body: row.body,
    createdAt: row.created_at,
  }
}

function emptyLead(projectId: string, createdBy: string | null): CrmLead {
  const now = new Date().toISOString()
  return {
    id: uid('crm'),
    projectId,
    stage: 'new',
    assignedTo: null,
    source: '',
    nextFollowUpAt: null,
    followUpNote: '',
    micrositeUrl: '',
    micrositeSlug: '',
    micrositeHeadline: '',
    micrositeSummary: '',
    micrositeNotes: '',
    micrositePublished: false,
    createdBy,
    createdAt: now,
    updatedAt: now,
  }
}

function loadDemo(): DemoStore {
  try {
    const raw = localStorage.getItem(DEMO_KEY)
    if (!raw) return { leads: [], activities: [] }
    const parsed = JSON.parse(raw) as DemoStore
    return {
      leads: parsed.leads ?? [],
      activities: parsed.activities ?? [],
    }
  } catch {
    return { leads: [], activities: [] }
  }
}

function saveDemo(store: DemoStore): void {
  localStorage.setItem(DEMO_KEY, JSON.stringify(store))
}

function patchToRow(patch: CrmLeadPatch): Record<string, unknown> {
  const row: Record<string, unknown> = {}
  if (patch.stage !== undefined) row.stage = patch.stage
  if (patch.assignedTo !== undefined) row.assigned_to = patch.assignedTo
  if (patch.source !== undefined) row.source = patch.source
  if (patch.nextFollowUpAt !== undefined) row.next_follow_up_at = patch.nextFollowUpAt
  if (patch.followUpNote !== undefined) row.follow_up_note = patch.followUpNote
  if (patch.micrositeUrl !== undefined) row.microsite_url = patch.micrositeUrl
  if (patch.micrositeSlug !== undefined) row.microsite_slug = patch.micrositeSlug
  if (patch.micrositeHeadline !== undefined) row.microsite_headline = patch.micrositeHeadline
  if (patch.micrositeSummary !== undefined) row.microsite_summary = patch.micrositeSummary
  if (patch.micrositeNotes !== undefined) row.microsite_notes = patch.micrositeNotes
  if (patch.micrositePublished !== undefined) row.microsite_published = patch.micrositePublished
  return row
}

export function followUpState(iso: string | null): 'none' | 'overdue' | 'today' | 'upcoming' {
  if (!iso) return 'none'
  const due = new Date(iso)
  if (Number.isNaN(due.getTime())) return 'none'
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  if (due < start) return 'overdue'
  if (due < end) return 'today'
  return 'upcoming'
}

export async function ensureCrmLeadsForProspects(
  jobs: Job[],
  createdBy: string | null,
): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabase()
    if (!supabase) throw new Error('Supabase not configured')
    const { error } = await supabase.rpc('ensure_crm_leads_for_prospects')
    if (error) throw error
    return
  }

  const store = loadDemo()
  const existing = new Set(store.leads.map((lead) => lead.projectId))
  let changed = false
  for (const job of jobs) {
    if (job.status !== 'prospect' || existing.has(job.id)) continue
    store.leads.push(emptyLead(job.id, createdBy))
    existing.add(job.id)
    changed = true
  }
  if (changed) saveDemo(store)
}

export async function listCrmLeads(): Promise<CrmLead[]> {
  if (!isSupabaseConfigured()) {
    return loadDemo().leads.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { data, error } = await supabase
    .from('crm_leads')
    .select('*')
    .order('updated_at', { ascending: false })
  if (error) throw error
  return ((data ?? []) as LeadRow[]).map(mapLead)
}

export async function getCrmLead(id: string): Promise<CrmLead | null> {
  if (!isSupabaseConfigured()) {
    return loadDemo().leads.find((lead) => lead.id === id) ?? null
  }
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { data, error } = await supabase.from('crm_leads').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data ? mapLead(data as LeadRow) : null
}

export async function getCrmLeadByProject(projectId: string): Promise<CrmLead | null> {
  if (!isSupabaseConfigured()) {
    return loadDemo().leads.find((lead) => lead.projectId === projectId) ?? null
  }
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { data, error } = await supabase
    .from('crm_leads')
    .select('*')
    .eq('project_id', projectId)
    .maybeSingle()
  if (error) throw error
  return data ? mapLead(data as LeadRow) : null
}

export async function updateCrmLead(id: string, patch: CrmLeadPatch): Promise<CrmLead> {
  if (!isSupabaseConfigured()) {
    const store = loadDemo()
    const index = store.leads.findIndex((lead) => lead.id === id)
    if (index < 0) throw new Error('Lead not found')
    const next: CrmLead = {
      ...store.leads[index],
      ...patch,
      updatedAt: new Date().toISOString(),
    }
    store.leads[index] = next
    saveDemo(store)
    return next
  }

  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { data, error } = await supabase
    .from('crm_leads')
    .update(patchToRow(patch))
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return mapLead(data as LeadRow)
}

export async function listCrmActivities(leadId: string): Promise<CrmActivity[]> {
  if (!isSupabaseConfigured()) {
    return loadDemo()
      .activities.filter((item) => item.leadId === leadId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { data, error } = await supabase
    .from('crm_activities')
    .select('*')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return ((data ?? []) as ActivityRow[]).map(mapActivity)
}

export async function addCrmActivity(input: {
  leadId: string
  authorId: string | null
  kind: CrmActivityKind
  body: string
}): Promise<CrmActivity> {
  const body = input.body.trim()
  if (!body) throw new Error('Enter a note.')

  if (!isSupabaseConfigured()) {
    const store = loadDemo()
    const activity: CrmActivity = {
      id: uid('crm-act'),
      leadId: input.leadId,
      authorId: input.authorId,
      kind: input.kind,
      body,
      createdAt: new Date().toISOString(),
    }
    store.activities.unshift(activity)
    const lead = store.leads.find((item) => item.id === input.leadId)
    if (lead) lead.updatedAt = activity.createdAt
    saveDemo(store)
    return activity
  }

  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { data, error } = await supabase
    .from('crm_activities')
    .insert({
      lead_id: input.leadId,
      author_id: input.authorId,
      kind: input.kind,
      body,
    })
    .select('*')
    .single()
  if (error) throw error
  return mapActivity(data as ActivityRow)
}

export async function deleteCrmActivity(id: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    const store = loadDemo()
    store.activities = store.activities.filter((item) => item.id !== id)
    saveDemo(store)
    return
  }

  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  const { error } = await supabase.from('crm_activities').delete().eq('id', id)
  if (error) throw error
}

export async function createCrmProspect(
  input: CreateCrmProspectInput,
  createdBy: string | null,
): Promise<{ leadId: string; job: Job | null }> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabase()
    if (!supabase) throw new Error('Supabase not configured')
    const { data, error } = await supabase.rpc('create_crm_prospect', {
      p_name: input.name,
      p_client: input.client,
      p_job_type: input.jobType,
      p_address: input.address,
      p_city: input.city,
      p_state: input.state,
      p_zip: input.zip,
      p_contact_name: input.contactName,
      p_contact_phone: input.contactPhone,
      p_contact_email: input.contactEmail,
      p_source: input.source,
      p_assigned_to: input.assignedTo,
    })
    if (error) throw error
    return { leadId: data as string, job: null }
  }

  const job: Job = {
    id: uid('job'),
    jobNumber: `GBC-${new Date().getFullYear()}-P${String(Date.now()).slice(-4)}`,
    name: input.name.trim(),
    customer: input.client.trim() || input.contactName.trim(),
    description: '',
    type: (input.jobType || 'General Construction') as Job['type'],
    status: 'prospect',
    scheduledDate: todayISO(),
    startTime: '08:00',
    address: input.address.trim(),
    city: input.city.trim(),
    state: input.state.trim() || 'CA',
    zip: input.zip.trim(),
    parkingInstructions: '',
    entranceInfo: '',
    accessInstructions: '',
    scopeOfWork: '',
    importantInstructions: '',
    requiredMaterials: '',
    safetyConsiderations: '',
    siteNotes: '',
    primaryContactId: '',
    projectManagerId: '',
    siteSupervisorId: '',
    otherContactIds: [],
    assignedCrewIds: [],
    checklist: [],
    materials: [],
    documents: [],
    notices: [],
    lat: 0,
    lng: 0,
  }

  const store = loadDemo()
  const lead = emptyLead(job.id, createdBy)
  lead.assignedTo = input.assignedTo
  lead.source = input.source.trim()
  store.leads.unshift(lead)
  store.activities.unshift({
    id: uid('crm-act'),
    leadId: lead.id,
    authorId: createdBy,
    kind: 'note',
    body: 'Prospect created in CRM.',
    createdAt: lead.createdAt,
  })
  saveDemo(store)
  return { leadId: lead.id, job }
}

export async function ensureCrmLeadForJob(
  job: Job,
  createdBy: string | null,
): Promise<CrmLead> {
  const existing = await getCrmLeadByProject(job.id)
  if (existing) return existing

  if (isSupabaseConfigured()) {
    const supabase = getSupabase()
    if (!supabase) throw new Error('Supabase not configured')
    const { data, error } = await supabase
      .from('crm_leads')
      .insert({ project_id: job.id, created_by: createdBy })
      .select('*')
      .single()
    if (error) throw error
    return mapLead(data as LeadRow)
  }

  const store = loadDemo()
  const lead = emptyLead(job.id, createdBy)
  store.leads.unshift(lead)
  saveDemo(store)
  return lead
}
