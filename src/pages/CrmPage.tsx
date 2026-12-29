import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Handshake, Plus } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card, SectionHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { SearchInput } from '../components/ui/SearchInput'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { JOB_TYPE_OPTIONS } from '../lib/supabase/admin'
import {
  createCrmProspect,
  ensureCrmLeadsForProspects,
  followUpState,
  listCrmLeads,
} from '../lib/supabase/crm'
import { cn, formatDateTime } from '../lib/utils'
import {
  CRM_STAGE_LABELS,
  CRM_STAGES,
  type CrmLead,
  type CrmStage,
} from '../types/crm'

const fieldClass =
  'mt-1.5 h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink outline-none focus:border-gold-line'

type FilterId = 'open' | 'follow_up' | CrmStage | 'all'

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: 'open', label: 'Open' },
  { id: 'follow_up', label: 'Follow-ups' },
  ...CRM_STAGES.map((stage) => ({ id: stage, label: CRM_STAGE_LABELS[stage] })),
  { id: 'all', label: 'All' },
]

export function CrmPage() {
  const { data, currentUser, addLocalJob, refreshRemote, remote } = useApp()
  const { session } = useAuth()
  const navigate = useNavigate()
  const [leads, setLeads] = useState<CrmLead[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<FilterId>('open')
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: '',
    client: '',
    jobType: 'General Construction',
    address: '',
    city: '',
    state: 'CA',
    zip: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    source: '',
    assignedTo: '',
  })

  const jobsById = useMemo(
    () => Object.fromEntries(data.jobs.map((job) => [job.id, job])),
    [data.jobs],
  )
  const crew = useMemo(
    () => data.contacts.filter((contact) => contact.isCrew).sort((a, b) => a.name.localeCompare(b.name)),
    [data.contacts],
  )
  const namesById = useMemo(
    () => Object.fromEntries(data.contacts.map((contact) => [contact.id, contact.name])),
    [data.contacts],
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        await ensureCrmLeadsForProspects(data.jobs, session?.user?.id ?? currentUser?.id ?? null)
        const next = await listCrmLeads()
        if (!cancelled) setLeads(next)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load CRM')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [currentUser?.id, data.jobs, session?.user?.id])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return leads
      .map((lead) => ({ lead, job: jobsById[lead.projectId] }))
      .filter(({ lead }) => {
        if (filter === 'open') return lead.stage !== 'won' && lead.stage !== 'lost'
        if (filter === 'follow_up') {
          const state = followUpState(lead.nextFollowUpAt)
          return state === 'overdue' || state === 'today'
        }
        if (filter !== 'all' && lead.stage !== filter) return false
        return true
      })
      .filter(({ lead, job }) => {
        if (!q) return true
        const hay = [
          job?.name,
          job?.jobNumber,
          job?.customer,
          job?.city,
          lead.source,
          lead.micrositeHeadline,
          namesById[lead.assignedTo ?? ''] ?? '',
        ]
          .join(' ')
          .toLowerCase()
        return hay.includes(q)
      })
  }, [filter, jobsById, leads, namesById, query])

  const openCount = leads.filter((lead) => lead.stage !== 'won' && lead.stage !== 'lost').length
  const followUpCount = leads.filter((lead) => {
    const state = followUpState(lead.nextFollowUpAt)
    return (state === 'overdue' || state === 'today') && lead.stage !== 'won' && lead.stage !== 'lost'
  }).length
  const estimatingCount = leads.filter((lead) => lead.stage === 'estimating').length
  const unassignedCount = leads.filter(
    (lead) => !lead.assignedTo && lead.stage !== 'won' && lead.stage !== 'lost',
  ).length

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) {
      setError('Prospect name is required.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const created = await createCrmProspect(
        {
          name: form.name.trim(),
          client: form.client.trim() || form.contactName.trim(),
          jobType: form.jobType,
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim() || 'CA',
          zip: form.zip.trim(),
          contactName: form.contactName.trim(),
          contactPhone: form.contactPhone.trim(),
          contactEmail: form.contactEmail.trim(),
          source: form.source.trim(),
          assignedTo: form.assignedTo || null,
        },
        session?.user?.id ?? currentUser?.id ?? null,
      )
      if (created.job) {
        addLocalJob(
          created.job,
          form.contactName.trim()
            ? {
                id: `contact-${created.job.id}`,
                name: form.contactName.trim(),
                role: 'Customer',
                phone: form.contactPhone.trim(),
                email: form.contactEmail.trim() || undefined,
                associatedJobIds: [created.job.id],
              }
            : undefined,
        )
      } else if (remote) {
        await refreshRemote()
      }
      setCreating(false)
      navigate(`/crm/leads/${created.leadId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create prospect')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="animate-fade-up">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal">Sales</p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink">CRM</h1>
            <p className="mt-1 max-w-2xl text-ink-muted">
              Track NEW Prospect jobs through the pipeline, assign leads, set follow-ups, write
              estimates, and store microsite details.
            </p>
          </div>
          <Button type="button" onClick={() => setCreating((open) => !open)}>
            <Plus className="h-4 w-4" />
            New prospect
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Open leads', value: openCount },
          { label: 'Follow-ups due', value: followUpCount },
          { label: 'Estimating', value: estimatingCount },
          { label: 'Unassigned', value: unassignedCount },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-border bg-surface-raised px-4 py-3"
          >
            <p className="text-2xl font-bold text-ink">{stat.value}</p>
            <p className="text-xs font-medium text-ink-muted">{stat.label}</p>
          </div>
        ))}
      </div>

      {creating && (
        <Card className="space-y-4 p-5">
          <SectionHeader
            title="New prospect"
            subtitle="Creates a NEW Prospect job and adds it to the sales pipeline."
          />
          <form onSubmit={(e) => void onCreate(e)} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold sm:col-span-2">
              Job / prospect name
              <input
                required
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              Client
              <input
                value={form.client}
                onChange={(e) => setForm((prev) => ({ ...prev, client: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              Job type
              <select
                value={form.jobType}
                onChange={(e) => setForm((prev) => ({ ...prev, jobType: e.target.value }))}
                className={fieldClass}
              >
                {JOB_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              Address
              <input
                value={form.address}
                onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              City
              <input
                value={form.city}
                onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              State
              <input
                value={form.state}
                onChange={(e) => setForm((prev) => ({ ...prev, state: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              ZIP
              <input
                value={form.zip}
                onChange={(e) => setForm((prev) => ({ ...prev, zip: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              Source
              <input
                value={form.source}
                onChange={(e) => setForm((prev) => ({ ...prev, source: e.target.value }))}
                placeholder="Referral, website, repeat client…"
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              Contact name
              <input
                value={form.contactName}
                onChange={(e) => setForm((prev) => ({ ...prev, contactName: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              Contact phone
              <input
                value={form.contactPhone}
                onChange={(e) => setForm((prev) => ({ ...prev, contactPhone: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              Contact email
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm((prev) => ({ ...prev, contactEmail: e.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="text-sm font-semibold">
              Assign to
              <select
                value={form.assignedTo}
                onChange={(e) => setForm((prev) => ({ ...prev, assignedTo: e.target.value }))}
                className={fieldClass}
              >
                <option value="">Unassigned</option>
                {crew.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Create prospect'}
              </Button>
              <Button type="button" variant="outline" onClick={() => setCreating(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      {error && (
        <p className="rounded-md border border-rose/30 bg-rose-soft px-3 py-2 text-sm text-rose">
          {error}
        </p>
      )}

      <div className="space-y-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search prospects, jobs, assignees…"
        />
        <div className="flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                'shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition',
                filter === item.id
                  ? 'bg-teal-fill text-on-teal'
                  : 'border border-gold-line/40 bg-surface-raised text-ink-muted hover:border-gold-line',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm font-semibold uppercase tracking-wider text-ink-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Handshake className="h-6 w-6" />}
          title="No prospects in this view"
          description="Create a prospect or mark a job as NEW Prospect to start the pipeline."
        />
      ) : (
        <div className="space-y-2">
          {rows.map(({ lead, job }) => {
            const follow = followUpState(lead.nextFollowUpAt)
            return (
              <Link
                key={lead.id}
                to={`/crm/leads/${lead.id}`}
                className="flex flex-wrap items-start gap-3 rounded-2xl border border-border bg-surface-raised px-4 py-3 transition hover:border-gold-line"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">
                    {job?.name ?? 'Prospect job'}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {job ? `${job.jobNumber} · ${job.customer}` : lead.projectId}
                    {lead.assignedTo ? ` · ${namesById[lead.assignedTo] ?? 'Assigned'}` : ' · Unassigned'}
                  </p>
                  {lead.nextFollowUpAt && (
                    <p
                      className={cn(
                        'mt-1 text-xs font-semibold',
                        follow === 'overdue' ? 'text-rose' : follow === 'today' ? 'text-gold' : 'text-ink-muted',
                      )}
                    >
                      Follow up {formatDateTime(lead.nextFollowUpAt)}
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="rounded-full bg-gold-soft px-2.5 py-1 text-xs font-semibold text-gold">
                    {CRM_STAGE_LABELS[lead.stage]}
                  </span>
                  {lead.micrositePublished && (
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-teal">
                      Microsite live
                    </span>
                  )}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
