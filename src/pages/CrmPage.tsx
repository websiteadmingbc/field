import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Handshake, Plus } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card, SectionHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { SearchInput } from '../components/ui/SearchInput'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import {
  addJobToCrm,
  ensureCrmLeadsForProspects,
  followUpState,
  listCrmLeads,
} from '../lib/supabase/crm'
import { cn, formatDateTime, statusLabel } from '../lib/utils'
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
  const { data, currentUser, updateJobStatus, refreshRemote, remote } = useApp()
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
    jobId: '',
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
  const leadProjectIds = useMemo(() => new Set(leads.map((lead) => lead.projectId)), [leads])
  const eligibleJobs = useMemo(
    () =>
      data.jobs
        .filter(
          (job) =>
            job.status !== 'prospect' &&
            job.status !== 'archived' &&
            !leadProjectIds.has(job.id),
        )
        .slice()
        .sort((a, b) => a.jobNumber.localeCompare(b.jobNumber)),
    [data.jobs, leadProjectIds],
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
    if (!form.jobId) {
      setError('Select a job with a different status.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const leadId = await addJobToCrm(
        {
          projectId: form.jobId,
          source: form.source.trim(),
          assignedTo: form.assignedTo || null,
        },
        session?.user?.id ?? currentUser?.id ?? null,
      )
      if (remote) {
        await refreshRemote()
      } else {
        updateJobStatus(form.jobId, 'prospect')
      }
      setCreating(false)
      navigate(`/crm/leads/${leadId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add job to CRM')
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
              NEW Prospect jobs appear here automatically. Use New prospect to add a job that
              currently has a different status.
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
            subtitle="Add a job that is not already NEW Prospect. Creating a NEW Prospect job also adds it to CRM."
          />
          <form onSubmit={(e) => void onCreate(e)} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold sm:col-span-2">
              Job
              <select
                required
                value={form.jobId}
                onChange={(e) => setForm((prev) => ({ ...prev, jobId: e.target.value }))}
                className={fieldClass}
              >
                <option value="">Select job…</option>
                {eligibleJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.jobNumber} — {job.name} ({statusLabel(job.status)})
                  </option>
                ))}
              </select>
            </label>
            {eligibleJobs.length === 0 && (
              <p className="text-sm text-ink-muted sm:col-span-2">
                No jobs with a different status are available. Create a job as NEW Prospect, or
                change an existing job to another status first.
              </p>
            )}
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
              <Button type="submit" disabled={saving || eligibleJobs.length === 0}>
                {saving ? 'Saving…' : 'Add to CRM'}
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
          description="NEW Prospect jobs appear automatically. Use New prospect to add a job with a different status."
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
