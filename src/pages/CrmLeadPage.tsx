import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, FileText, Plus, Trash2 } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card, SectionHeader } from '../components/ui/Card'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { listEstimates } from '../lib/supabase/billing'
import { isSupabaseConfigured } from '../lib/supabase/client'
import {
  addCrmActivity,
  deleteCrmActivity,
  ensureCrmLeadForJob,
  followUpState,
  getCrmLead,
  listCrmActivities,
  updateCrmLead,
} from '../lib/supabase/crm'
import { cn, formatDateTime } from '../lib/utils'
import { computeTotals, ESTIMATE_STATUS_LABELS, formatMoney, type Estimate } from '../types/billing'
import {
  CRM_ACTIVITY_KINDS,
  CRM_ACTIVITY_LABELS,
  CRM_STAGE_LABELS,
  CRM_STAGES,
  type CrmActivity,
  type CrmActivityKind,
  type CrmLead,
  type CrmStage,
} from '../types/crm'

const fieldClass =
  'mt-1.5 h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink outline-none focus:border-gold-line'
const areaClass =
  'mt-1.5 min-h-[88px] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-gold-line'

function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function CrmLeadPage() {
  const { leadId, jobId } = useParams()
  const navigate = useNavigate()
  const { data, getJob, updateJobStatus, currentUser, refreshRemote, remote } = useApp()
  const { session } = useAuth()
  const [lead, setLead] = useState<CrmLead | null>(null)
  const [activities, setActivities] = useState<CrmActivity[]>([])
  const [estimates, setEstimates] = useState<Estimate[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [activityKind, setActivityKind] = useState<CrmActivityKind>('note')
  const [activityBody, setActivityBody] = useState('')

  const job = lead ? getJob(lead.projectId) : jobId ? getJob(jobId) : undefined
  const crew = useMemo(
    () => data.contacts.filter((contact) => contact.isCrew).sort((a, b) => a.name.localeCompare(b.name)),
    [data.contacts],
  )
  const namesById = useMemo(
    () => Object.fromEntries(data.contacts.map((contact) => [contact.id, contact.name])),
    [data.contacts],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      let next: CrmLead | null = null
      if (leadId) next = await getCrmLead(leadId)
      else if (jobId) {
        const foundJob = getJob(jobId)
        if (!foundJob) throw new Error('Job not found')
        next = await ensureCrmLeadForJob(foundJob, session?.user?.id ?? currentUser?.id ?? null)
        navigate(`/crm/leads/${next.id}`, { replace: true })
        return
      }
      if (!next) throw new Error('Prospect not found')
      setLead(next)
      setActivities(await listCrmActivities(next.id))
      if (isSupabaseConfigured()) {
        setEstimates(await listEstimates(next.projectId))
      } else {
        setEstimates([])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load prospect')
    } finally {
      setLoading(false)
    }
  }, [currentUser?.id, getJob, jobId, leadId, navigate, session?.user?.id])

  useEffect(() => {
    void load()
  }, [load])

  async function savePatch(patch: Parameters<typeof updateCrmLead>[1], message: string) {
    if (!lead) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const saved = await updateCrmLead(lead.id, patch)
      setLead(saved)
      setNotice(message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function onStageChange(stage: CrmStage) {
    if (!lead) return
    await savePatch({ stage }, 'Stage updated.')
    await addCrmActivity({
      leadId: lead.id,
      authorId: session?.user?.id ?? currentUser?.id ?? null,
      kind: 'note',
      body: `Stage set to ${CRM_STAGE_LABELS[stage]}.`,
    })
    setActivities(await listCrmActivities(lead.id))
    if (stage === 'won' && job?.status === 'prospect') {
      updateJobStatus(job.id, 'scheduled')
      if (remote) await refreshRemote()
    }
  }

  async function onSaveDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!lead) return
    const form = new FormData(e.currentTarget)
    const followLocal = String(form.get('nextFollowUpAt') ?? '')
    await savePatch(
      {
        assignedTo: String(form.get('assignedTo') ?? '') || null,
        source: String(form.get('source') ?? ''),
        nextFollowUpAt: followLocal ? new Date(followLocal).toISOString() : null,
        followUpNote: String(form.get('followUpNote') ?? ''),
      },
      'Lead details saved.',
    )
  }

  async function onSaveMicrosite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!lead) return
    const form = new FormData(e.currentTarget)
    await savePatch(
      {
        micrositeUrl: String(form.get('micrositeUrl') ?? ''),
        micrositeSlug: String(form.get('micrositeSlug') ?? ''),
        micrositeHeadline: String(form.get('micrositeHeadline') ?? ''),
        micrositeSummary: String(form.get('micrositeSummary') ?? ''),
        micrositeNotes: String(form.get('micrositeNotes') ?? ''),
        micrositePublished: form.get('micrositePublished') === 'on',
      },
      'Microsite details saved.',
    )
  }

  async function onAddActivity(e: FormEvent) {
    e.preventDefault()
    if (!lead) return
    setSaving(true)
    setError(null)
    try {
      await addCrmActivity({
        leadId: lead.id,
        authorId: session?.user?.id ?? currentUser?.id ?? null,
        kind: activityKind,
        body: activityBody,
      })
      setActivityBody('')
      setActivities(await listCrmActivities(lead.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add activity')
    } finally {
      setSaving(false)
    }
  }

  async function onDeleteActivity(activityId: string) {
    if (!lead || !confirm('Delete this activity?')) return
    setSaving(true)
    setError(null)
    try {
      await deleteCrmActivity(activityId)
      setActivities(await listCrmActivities(lead.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete activity')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <p className="text-sm font-semibold uppercase tracking-wider text-ink-muted">Loading…</p>
  }

  if (!lead) {
    return (
      <div className="space-y-4">
        <Link to="/crm" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-teal">
          <ArrowLeft className="h-4 w-4" />
          CRM
        </Link>
        <p className="text-sm text-rose">{error ?? 'Prospect not found.'}</p>
      </div>
    )
  }

  const follow = followUpState(lead.nextFollowUpAt)

  return (
    <div className="space-y-5">
      <Link to="/crm" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-teal">
        <ArrowLeft className="h-4 w-4" />
        CRM
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal">
            {job?.jobNumber ?? 'NEW Prospect'}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink">
            {job?.name ?? 'Prospect'}
          </h1>
          <p className="mt-1 text-ink-muted">
            {job ? `${job.customer} · ${job.type}` : 'Linked job'}
          </p>
        </div>
        {job && (
          <Link to={`/jobs/${job.id}`}>
            <Button type="button" variant="outline" size="sm">
              Open job
            </Button>
          </Link>
        )}
      </header>

      {error && (
        <p className="rounded-md border border-rose/30 bg-rose-soft px-3 py-2 text-sm text-rose">{error}</p>
      )}
      {notice && (
        <p className="rounded-md border border-emerald/30 bg-emerald-soft px-3 py-2 text-sm text-emerald">
          {notice}
        </p>
      )}

      <Card className="space-y-4 p-5">
        <SectionHeader title="Pipeline" subtitle="Move the prospect and assign the salesperson." />
        <div className="flex flex-wrap gap-2">
          {CRM_STAGES.map((stage) => (
            <button
              key={stage}
              type="button"
              disabled={saving}
              onClick={() => void onStageChange(stage)}
              className={cn(
                'rounded-full px-3 py-1.5 text-sm font-semibold transition',
                lead.stage === stage
                  ? 'bg-teal-fill text-on-teal'
                  : 'border border-gold-line/40 bg-surface text-ink-muted hover:border-gold-line',
              )}
            >
              {CRM_STAGE_LABELS[stage]}
            </button>
          ))}
        </div>
        <form key={`details-${lead.updatedAt}`} onSubmit={(e) => void onSaveDetails(e)} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            Assigned to
            <select name="assignedTo" defaultValue={lead.assignedTo ?? ''} className={fieldClass}>
              <option value="">Unassigned</option>
              {crew.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Source
            <input name="source" defaultValue={lead.source} className={fieldClass} />
          </label>
          <label className="text-sm font-semibold">
            Next follow-up
            <input
              type="datetime-local"
              name="nextFollowUpAt"
              defaultValue={toLocalInput(lead.nextFollowUpAt)}
              className={fieldClass}
            />
          </label>
          <label className="text-sm font-semibold">
            Follow-up note
            <input name="followUpNote" defaultValue={lead.followUpNote} className={fieldClass} />
          </label>
          {lead.nextFollowUpAt && (
            <p
              className={cn(
                'text-sm font-semibold sm:col-span-2',
                follow === 'overdue' ? 'text-rose' : follow === 'today' ? 'text-gold' : 'text-ink-muted',
              )}
            >
              {follow === 'overdue' ? 'Overdue' : follow === 'today' ? 'Due today' : 'Upcoming'}:{' '}
              {formatDateTime(lead.nextFollowUpAt)}
              {lead.followUpNote ? ` — ${lead.followUpNote}` : ''}
            </p>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={saving}>
              Save assignment & follow-up
            </Button>
          </div>
        </form>
      </Card>

      <Card className="space-y-4 p-5">
        <SectionHeader
          title="Microsite"
          subtitle="Store the prospect microsite URL, headline, and publishing notes."
        />
        <form key={`microsite-${lead.updatedAt}`} onSubmit={(e) => void onSaveMicrosite(e)} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold sm:col-span-2">
            Microsite URL
            <input name="micrositeUrl" defaultValue={lead.micrositeUrl} className={fieldClass} />
          </label>
          <label className="text-sm font-semibold">
            Slug
            <input name="micrositeSlug" defaultValue={lead.micrositeSlug} className={fieldClass} />
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm font-semibold">
            <input
              type="checkbox"
              name="micrositePublished"
              defaultChecked={lead.micrositePublished}
              className="h-4 w-4"
            />
            Published
          </label>
          <label className="text-sm font-semibold sm:col-span-2">
            Headline
            <input name="micrositeHeadline" defaultValue={lead.micrositeHeadline} className={fieldClass} />
          </label>
          <label className="text-sm font-semibold sm:col-span-2">
            Summary
            <textarea name="micrositeSummary" defaultValue={lead.micrositeSummary} className={areaClass} />
          </label>
          <label className="text-sm font-semibold sm:col-span-2">
            Internal notes
            <textarea name="micrositeNotes" defaultValue={lead.micrositeNotes} className={areaClass} />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" disabled={saving}>
              Save microsite
            </Button>
            {lead.micrositeUrl && (
              <a href={lead.micrositeUrl} target="_blank" rel="noreferrer">
                <Button type="button" variant="outline">
                  <ExternalLink className="h-4 w-4" />
                  Open microsite
                </Button>
              </a>
            )}
          </div>
        </form>
      </Card>

      <Card className="space-y-4 p-5">
        <SectionHeader
          title="Estimates"
          subtitle="Write and open estimates for this prospect job."
          action={
            job ? (
              <Link to={`/crm/estimates/new?job=${job.id}`}>
                <Button type="button" size="sm">
                  <Plus className="h-4 w-4" />
                  New estimate
                </Button>
              </Link>
            ) : null
          }
        />
        {!isSupabaseConfigured() ? (
          <p className="text-sm text-ink-muted">Estimates need a live Supabase connection.</p>
        ) : estimates.length === 0 ? (
          <p className="text-sm text-ink-muted">No estimates yet for this job.</p>
        ) : (
          <div className="space-y-2">
            {estimates.map((estimate) => (
              <Link
                key={estimate.id}
                to={`/crm/estimates/${estimate.id}`}
                className="flex items-center gap-3 rounded-xl border border-border px-3 py-2 hover:border-gold-line"
              >
                <FileText className="h-4 w-4 text-teal" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {estimate.estimateNumber} · {estimate.title}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {ESTIMATE_STATUS_LABELS[estimate.status]} ·{' '}
                    {formatMoney(computeTotals(estimate.lineItems, estimate.taxRatePct).total)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-5">
        <SectionHeader title="Activity" subtitle="Calls, visits, notes, and follow-ups." />
        <form onSubmit={(e) => void onAddActivity(e)} className="grid gap-3 sm:grid-cols-[160px_1fr_auto]">
          <select
            value={activityKind}
            onChange={(e) => setActivityKind(e.target.value as CrmActivityKind)}
            className={fieldClass}
          >
            {CRM_ACTIVITY_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {CRM_ACTIVITY_LABELS[kind]}
              </option>
            ))}
          </select>
          <input
            value={activityBody}
            onChange={(e) => setActivityBody(e.target.value)}
            placeholder="What happened?"
            className={fieldClass}
          />
          <Button type="submit" disabled={saving || !activityBody.trim()}>
            Add
          </Button>
        </form>
        <div className="space-y-2">
          {activities.length === 0 ? (
            <p className="text-sm text-ink-muted">No activity yet.</p>
          ) : (
            activities.map((item) => (
              <div key={item.id} className="flex items-start gap-3 rounded-xl border border-border px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-teal">
                    {CRM_ACTIVITY_LABELS[item.kind]}
                    {item.authorId ? ` · ${namesById[item.authorId] ?? 'Team'}` : ''}
                  </p>
                  <p className="mt-1 text-sm text-ink">{item.body}</p>
                  <p className="mt-1 text-xs text-ink-muted">{formatDateTime(item.createdAt)}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={saving}
                  onClick={() => void onDeleteActivity(item.id)}
                  aria-label="Delete activity"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  )
}
