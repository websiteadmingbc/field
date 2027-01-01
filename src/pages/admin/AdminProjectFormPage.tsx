import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Archive, ArrowLeft, Trash2 } from 'lucide-react'
import { JobDocumentsPanel } from '../../components/documents/JobDocumentsPanel'
import { JobChatPanel } from '../../components/messages/JobChatPanel'
import { JobCustomerPanel } from '../../components/messages/JobCustomerPanel'
import { JobSchedulePanel } from '../../components/schedule/JobSchedulePanel'
import { onJobCompletedDocuments } from '../../lib/supabase/documents'
import { useAuth } from '../../context/AuthContext'
import { useMessaging } from '../../context/MessagingContext'
import {
  canPinJobDocuments,
  canPurgeDocuments,
  canSetDocumentLegalHold,
} from '../../types/auth'
import {
  customerThreadUnreadCount,
  getCustomerThreadReadAt,
  markCustomerThreadRead,
} from '../../lib/customerThreadRead'
import { galleryPhotoOrder } from '../../lib/photoGroups'
import { PhotoCapturePanel } from '../../components/PhotoCapturePanel'
import { PhotoGallery } from '../../components/PhotoGallery'
import { Button } from '../../components/ui/Button'
import { Card, SectionHeader } from '../../components/ui/Card'
import { Lightbox } from '../../components/ui/Lightbox'
import {
  APP_ROLE_OPTIONS,
  createProject,
  deleteProject,
  deleteSiteContact,
  emptyProjectInput,
  fetchAssignments,
  fetchProfiles,
  fetchProject,
  fetchSiteContacts,
  JOB_ACTIVE_STATUS_OPTIONS,
  JOB_TYPE_OPTIONS,
  peekNextJobNumber,
  projectToInput,
  setProjectAssignments,
  setProjectStatus,
  updateProject,
  upsertSiteContact,
  type ProjectInput,
  type SiteContactRow,
} from '../../lib/supabase/admin'
import type { Profile } from '../../types/auth'
import { roleLabel } from '../../types/auth'
import { geocodeAddress, statusLabel } from '../../lib/utils'
import { useApp } from '../../context/AppContext'
import type { JobPhoto } from '../../types'

type Tab = 'details' | 'crew' | 'contacts' | 'communications' | 'schedule' | 'documents' | 'photos' | 'messages'

const JOB_TABS: Array<{ id: Tab; label: string }> = [
  { id: 'schedule', label: 'Schedule' },
  { id: 'crew', label: 'Crew' },
  { id: 'messages', label: 'Team Chat' },
  { id: 'communications', label: 'Customer' },
  { id: 'documents', label: 'Documents' },
  { id: 'photos', label: 'Photos' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'details', label: 'Details' },
]

const fieldClass =
  'mt-1.5 h-11 w-full rounded-md border border-border bg-surface px-3 text-ink outline-none focus:border-gold-line'
const areaClass =
  'mt-1.5 min-h-[88px] w-full rounded-md border border-border bg-surface px-3 py-2 text-ink outline-none focus:border-gold-line'

export function AdminProjectFormPage() {
  const { projectId } = useParams()
  const isNew = !projectId || projectId === 'new'
  const navigate = useNavigate()
  const { refreshRemote, remote, data } = useApp()
  const { profile, session } = useAuth()
  const { conversations } = useMessaging()
  const purgeDocs = canPurgeDocuments(profile?.app_role)
  const holdDocs = canSetDocumentLegalHold(profile?.app_role)
  const pinDocs = canPinJobDocuments(profile?.app_role)
  const userId = profile?.id ?? session?.user?.id ?? data.currentUserId

  const [tab, setTab] = useState<Tab>(isNew ? 'details' : 'schedule')
  const [form, setForm] = useState<ProjectInput>(emptyProjectInput())
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [assignedIds, setAssignedIds] = useState<string[]>([])
  const [assignmentRoles, setAssignmentRoles] = useState<Record<string, string>>({})
  const [contacts, setContacts] = useState<SiteContactRow[]>([])
  const [contactForm, setContactForm] = useState({
    full_name: '',
    contact_role: '',
    phone: '',
    email: '',
    is_primary: false,
  })
  const [editingContactId, setEditingContactId] = useState<string | null>(null)
  const [customerReadTick, setCustomerReadTick] = useState(0)
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [lightbox, setLightbox] = useState<JobPhoto | null>(null)
  const [statusAtLoad, setStatusAtLoad] = useState<ProjectInput['status'] | null>(null)

  const projectPhotos = useMemo(
    () =>
      !projectId || isNew
        ? []
        : data.photos
            .filter((p) => p.jobId === projectId)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [data.photos, projectId, isNew],
  )

  const projectCommunications = useMemo(
    () =>
      !projectId || isNew
        ? []
        : data.customerCommunications.filter((c) => c.jobId === projectId),
    [data.customerCommunications, projectId, isNew],
  )

  const teamChatUnread = useMemo(() => {
    if (!projectId || isNew) return 0
    return (
      conversations.find((conversation) => conversation.kind === 'job' && conversation.projectId === projectId)
        ?.unreadCount ?? 0
    )
  }, [conversations, projectId, isNew])

  const customerUnread = useMemo(() => {
    if (!projectId || isNew || !userId) return 0
    const customerNames = [
      form.client,
      ...contacts.filter((contact) => contact.is_primary).map((contact) => contact.full_name),
      ...contacts.map((contact) => contact.full_name),
    ]
    return customerThreadUnreadCount(
      projectCommunications,
      userId,
      getCustomerThreadReadAt(userId, projectId),
      customerNames,
    )
  }, [projectCommunications, projectId, isNew, userId, customerReadTick, form.client, contacts])

  useEffect(() => {
    if (tab !== 'communications' || !projectId || isNew || !userId) return
    markCustomerThreadRead(userId, projectId)
    setCustomerReadTick((tick) => tick + 1)
  }, [tab, projectId, isNew, userId, projectCommunications.length])

  const title = useMemo(
    () => (isNew ? 'New Job' : form.name || 'Edit job'),
    [isNew, form.name],
  )

  const load = useCallback(async () => {
    if (isNew || !projectId) {
      setForm(emptyProjectInput())
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [project, assignments, siteContacts, people] = await Promise.all([
        fetchProject(projectId),
        fetchAssignments(projectId),
        fetchSiteContacts(projectId),
        fetchProfiles(),
      ])
      if (!project) throw new Error('Job not found')
      const input = projectToInput(project)
      setForm(input)
      setStatusAtLoad(input.status)
      setAssignedIds(assignments.map((a) => a.user_id))
      setAssignmentRoles(
        Object.fromEntries(assignments.map((a) => [a.user_id, a.assignment_role])),
      )
      setContacts(siteContacts)
      setProfiles(people.filter((p) => p.active))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load job')
    } finally {
      setLoading(false)
    }
  }, [isNew, projectId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!isNew) return
    void fetchProfiles()
      .then((people) => setProfiles(people.filter((p) => p.active)))
      .catch(() => undefined)
    void peekNextJobNumber()
      .then((jobNumber) => setForm((prev) => ({ ...prev, job_number: jobNumber })))
      .catch(() => undefined)
  }, [isNew])

  function setField<K extends keyof ProjectInput>(key: K, value: ProjectInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function onSaveDetails(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      if (!form.name.trim()) {
        throw new Error('Job name is required.')
      }
      const payload = {
        ...form,
        job_number: form.job_number.trim(),
        name: form.name.trim(),
        scheduled_date: form.scheduled_date || null,
      }
      // Fill map pins from the street address when coords are missing
      if ((payload.lat == null || payload.lng == null || (payload.lat === 0 && payload.lng === 0)) &&
          payload.address.trim()) {
        const coords = await geocodeAddress(
          `${payload.address}, ${payload.city}, ${payload.state} ${payload.zip}`,
        )
        if (coords) {
          payload.lat = coords.lat
          payload.lng = coords.lng
          setForm((prev) => ({ ...prev, lat: coords.lat, lng: coords.lng }))
        }
      }
      if (isNew) {
        const created = await createProject(payload)
        if (remote) await refreshRemote()
        navigate(`/admin/projects/${created.id}`, { replace: true })
        setNotice('Job created. Assign crew and site contacts next.')
      } else if (projectId) {
        await updateProject(projectId, payload)
        if (remote) await refreshRemote()
        let extra = ''
        if (payload.status === 'completed' && statusAtLoad !== 'completed') {
          const archiveWorking = confirm(
            'Job marked completed. Set retention on documents and archive working docs (RFIs, submittals, logs, correspondence, photos)? Closeout and drawings stay active.',
          )
          try {
            const result = await onJobCompletedDocuments(projectId, { archiveWorking })
            extra = archiveWorking
              ? ` Retention set on ${result.retentionUpdated}; archived ${result.archived} working docs.`
              : ` Retention set on ${result.retentionUpdated} docs.`
          } catch (docErr) {
            extra = ` Document retention failed: ${docErr instanceof Error ? docErr.message : 'error'}`
          }
        }
        setStatusAtLoad(payload.status)
        setNotice(`Job saved.${extra}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function onSaveCrew() {
    if (!projectId || isNew) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await setProjectAssignments(projectId, assignedIds, assignmentRoles)
      if (remote) await refreshRemote()
      setNotice('Crew assignments saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save assignments')
    } finally {
      setSaving(false)
    }
  }

  function startEditContact(c: SiteContactRow) {
    setEditingContactId(c.id)
    setContactForm({
      full_name: c.full_name,
      contact_role: c.contact_role,
      phone: c.phone,
      email: c.email ?? '',
      is_primary: c.is_primary,
    })
    setNotice(null)
  }

  function cancelEditContact() {
    setEditingContactId(null)
    setContactForm({
      full_name: '',
      contact_role: '',
      phone: '',
      email: '',
      is_primary: false,
    })
  }

  async function onAddContact(e: FormEvent) {
    e.preventDefault()
    if (!projectId || isNew) return
    setSaving(true)
    setError(null)
    try {
      if (!contactForm.full_name.trim()) throw new Error('Contact name is required.')
      const wasEditing = Boolean(editingContactId)
      await upsertSiteContact({
        id: editingContactId ?? undefined,
        project_id: projectId,
        full_name: contactForm.full_name.trim(),
        contact_role: contactForm.contact_role.trim(),
        phone: contactForm.phone.trim(),
        email: contactForm.email.trim() || null,
        is_primary: contactForm.is_primary,
      })
      cancelEditContact()
      setContacts(await fetchSiteContacts(projectId))
      if (remote) await refreshRemote()
      setNotice(wasEditing ? 'Site contact updated.' : 'Site contact saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save contact')
    } finally {
      setSaving(false)
    }
  }

  async function onDeleteContact(id: string) {
    if (!projectId || !confirm('Remove this site contact?')) return
    setSaving(true)
    try {
      await deleteSiteContact(id)
      setContacts(await fetchSiteContacts(projectId))
      if (remote) await refreshRemote()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setSaving(false)
    }
  }

  async function onArchiveProject() {
    if (!projectId || isNew) return
    if (!confirm('Archive this job? It will leave My Jobs lists but stay available in All Jobs when showing archived.'))
      return
    setSaving(true)
    setError(null)
    try {
      const updated = await setProjectStatus(projectId, 'archived')
      setForm(projectToInput(updated))
      if (remote) await refreshRemote()
      setNotice('Job archived.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Archive failed')
    } finally {
      setSaving(false)
    }
  }

  async function onUnarchiveProject() {
    if (!projectId || isNew) return
    setSaving(true)
    setError(null)
    try {
      const updated = await setProjectStatus(projectId, 'on_hold')
      setForm(projectToInput(updated))
      if (remote) await refreshRemote()
      setNotice('Job restored to On Hold. Update status as needed.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed')
    } finally {
      setSaving(false)
    }
  }

  async function onDeleteProject() {
    if (!projectId || isNew) return
    if (!confirm('Delete this job and its logs/photos/notices? This cannot be undone.')) return
    setSaving(true)
    try {
      await deleteProject(projectId)
      if (remote) await refreshRemote()
      navigate('/admin/projects', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
      setSaving(false)
    }
  }

  if (loading) {
    return <p className="text-sm font-semibold uppercase tracking-wider text-ink-muted">Loading…</p>
  }

  return (
    <div className="space-y-5 animate-fade-up stagger-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/admin/projects"
            className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-teal hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Jobs
          </Link>
          <h2 className="mt-2 font-display text-2xl font-semibold text-ink">{title}</h2>
        </div>
        {!isNew && (
          <div className="flex flex-wrap gap-2">
            {form.status === 'archived' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => void onUnarchiveProject()}
              >
                <Archive className="h-4 w-4" />
                Unarchive
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => void onArchiveProject()}
              >
                <Archive className="h-4 w-4" />
                Archive
              </Button>
            )}
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={saving}
              onClick={() => void onDeleteProject()}
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          </div>
        )}
      </div>

      {!isNew && (
        <div className="flex flex-wrap gap-2">
          {JOB_TABS.map(({ id, label }) => {
            const unread =
              id === 'messages' ? teamChatUnread : id === 'communications' ? customerUnread : 0
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={
                  tab === id
                    ? 'inline-flex items-center gap-2 rounded-md bg-teal-fill px-3 py-2 text-sm font-semibold uppercase tracking-wide text-on-teal'
                    : 'inline-flex items-center gap-2 rounded-md border border-gold-line/40 bg-surface-raised px-3 py-2 text-sm font-semibold uppercase tracking-wide text-ink-muted'
                }
              >
                {label}
                {unread > 0 && (
                  <span
                    className={
                      tab === id
                        ? 'rounded-full bg-black/20 px-2 py-0.5 text-xs font-semibold normal-case tracking-normal'
                        : 'rounded-full bg-teal-fill px-2 py-0.5 text-xs font-semibold normal-case tracking-normal text-on-teal'
                    }
                  >
                    {unread}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {error && (
        <p className="rounded-md border border-rose/30 bg-rose-soft px-3 py-2 text-sm text-rose">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-md border border-emerald/30 bg-emerald-soft px-3 py-2 text-sm text-emerald">
          {notice}
        </p>
      )}

      {(isNew || tab === 'details') && (
        <form onSubmit={onSaveDetails} className="space-y-4">
          <Card className="space-y-4 p-5">
            <SectionHeader title="Job details" subtitle="Visible to assigned crew in the field app" />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Job number
                <input
                  readOnly
                  value={form.job_number || (isNew ? 'Assigned on save' : '')}
                  className={`${fieldClass} cursor-default text-ink-muted`}
                />
                <span className="mt-1 block text-xs font-medium text-ink-subtle">
                  Assigned automatically in sequence.
                </span>
              </label>
              <label className="text-sm font-semibold">
                Job name
                <input
                  required
                  value={form.name}
                  onChange={(e) => setField('name', e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="text-sm font-semibold">
                Client
                <input
                  value={form.client}
                  onChange={(e) => setField('client', e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="text-sm font-semibold">
                Job type
                <select
                  value={form.job_type}
                  onChange={(e) => setField('job_type', e.target.value)}
                  className={fieldClass}
                >
                  {JOB_TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Status
                <select
                  value={form.status === 'archived' ? 'archived' : form.status}
                  onChange={(e) => setField('status', e.target.value as ProjectInput['status'])}
                  className={fieldClass}
                  disabled={form.status === 'archived'}
                >
                  {form.status === 'archived' ? (
                    <option value="archived">{statusLabel('archived')}</option>
                  ) : (
                    JOB_ACTIVE_STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {statusLabel(s)}
                      </option>
                    ))
                  )}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Scheduled date
                <input
                  type="date"
                  value={form.scheduled_date ?? ''}
                  onChange={(e) => setField('scheduled_date', e.target.value || null)}
                  className={fieldClass}
                />
              </label>
              <label className="text-sm font-semibold">
                Start time
                <input
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setField('start_time', e.target.value)}
                  className={fieldClass}
                />
              </label>
            </div>
            <label className="block text-sm font-semibold">
              Description
              <textarea
                value={form.description}
                onChange={(e) => setField('description', e.target.value)}
                className={areaClass}
              />
            </label>
          </Card>

          <Card className="space-y-4 p-5">
            <SectionHeader title="Location" />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold sm:col-span-2">
                Address
                <input
                  value={form.address}
                  onChange={(e) => setField('address', e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="text-sm font-semibold">
                City
                <input value={form.city} onChange={(e) => setField('city', e.target.value)} className={fieldClass} />
              </label>
              <label className="text-sm font-semibold">
                State
                <input
                  value={form.state}
                  onChange={(e) => setField('state', e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="text-sm font-semibold">
                ZIP
                <input value={form.zip} onChange={(e) => setField('zip', e.target.value)} className={fieldClass} />
              </label>
            </div>
          </Card>

          <Card className="space-y-4 p-5">
            <SectionHeader title="Site instructions" />
            {(
              [
                ['parking_instructions', 'Parking'],
                ['entrance_info', 'Entrance'],
                ['access_instructions', 'Access'],
                ['scope_of_work', 'Scope of work'],
                ['important_instructions', 'Important instructions'],
                ['required_materials', 'Required materials'],
                ['safety_considerations', 'Safety'],
                ['site_notes', 'Site notes'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block text-sm font-semibold">
                {label}
                <textarea
                  value={form[key]}
                  onChange={(e) => setField(key, e.target.value)}
                  className={areaClass}
                />
              </label>
            ))}
          </Card>

          <Button type="submit" disabled={saving}>
            {saving ? 'Saving…' : isNew ? 'Create job' : 'Save job'}
          </Button>
        </form>
      )}

      {!isNew && tab === 'crew' && (
        <Card className="space-y-4 p-5">
          <SectionHeader
            title="Crew"
            subtitle="Who can see and work this job (crew & supervisors)"
          />
          <ul className="divide-y divide-border rounded-xl border border-border">
            {profiles.map((p) => {
              const checked = assignedIds.includes(p.id)
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                  <label className="flex min-w-0 flex-1 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setAssignedIds((prev) =>
                          e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                        )
                        if (e.target.checked && !assignmentRoles[p.id]) {
                          setAssignmentRoles((prev) => ({
                            ...prev,
                            [p.id]: p.app_role === 'crew' ? 'crew' : p.app_role,
                          }))
                        }
                      }}
                      className="h-4 w-4 accent-[var(--bf-gold-fill)]"
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{p.full_name}</span>
                      <span className="block text-xs text-ink-muted">
                        {p.title || roleLabel(p.app_role)} · {p.email}
                      </span>
                    </span>
                  </label>
                  {checked && (
                    <select
                      value={assignmentRoles[p.id] || 'crew'}
                      onChange={(e) =>
                        setAssignmentRoles((prev) => ({ ...prev, [p.id]: e.target.value }))
                      }
                      className="h-9 rounded-md border border-border bg-surface px-2 text-xs font-semibold"
                    >
                      {APP_ROLE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {roleLabel(r)}
                        </option>
                      ))}
                    </select>
                  )}
                </li>
              )
            })}
          </ul>
          <Button type="button" disabled={saving} onClick={() => void onSaveCrew()}>
            {saving ? 'Saving…' : 'Save assignments'}
          </Button>
        </Card>
      )}

      {!isNew && tab === 'contacts' && (
        <div className="space-y-4">
          <Card className="space-y-3 p-5">
            <SectionHeader title="Contacts" subtitle="Customer / GC / inspector for this job" />
            {contacts.length === 0 ? (
              <p className="text-sm text-ink-muted">No site contacts yet.</p>
            ) : (
              <ul className="space-y-2">
                {contacts.map((c) => (
                  <li
                    key={c.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border px-3 py-3"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        {c.full_name}
                        {c.is_primary ? (
                          <span className="ml-2 text-xs uppercase tracking-wider text-teal">
                            Primary
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {c.contact_role || 'Contact'}
                        {c.phone ? ` · ${c.phone}` : ''}
                        {c.email ? ` · ${c.email}` : ''}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => startEditContact(c)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void onDeleteContact(c.id)}
                      >
                        Remove
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <form onSubmit={onAddContact} className="space-y-3">
              <SectionHeader
                title={editingContactId ? 'Edit site contact' : 'Add site contact'}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Name
                  <input
                    required
                    value={contactForm.full_name}
                    onChange={(e) => setContactForm((f) => ({ ...f, full_name: e.target.value }))}
                    className={fieldClass}
                  />
                </label>
                <label className="text-sm font-semibold">
                  Role
                  <input
                    value={contactForm.contact_role}
                    onChange={(e) => setContactForm((f) => ({ ...f, contact_role: e.target.value }))}
                    placeholder="Owner, GC, Inspector…"
                    className={fieldClass}
                  />
                </label>
                <label className="text-sm font-semibold">
                  Phone
                  <input
                    value={contactForm.phone}
                    onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))}
                    className={fieldClass}
                  />
                </label>
                <label className="text-sm font-semibold">
                  Email
                  <input
                    type="email"
                    value={contactForm.email}
                    onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                    className={fieldClass}
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={contactForm.is_primary}
                  onChange={(e) => setContactForm((f) => ({ ...f, is_primary: e.target.checked }))}
                  className="h-4 w-4 accent-[var(--bf-gold-fill)]"
                />
                Primary contact
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : editingContactId ? 'Save changes' : 'Add contact'}
                </Button>
                {editingContactId && (
                  <Button type="button" variant="outline" onClick={cancelEditContact}>
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          </Card>
        </div>
      )}

      {!isNew && tab === 'communications' && projectId && (
        <JobCustomerPanel jobId={projectId} customerName={form.client} />
      )}

      {!isNew && tab === 'schedule' && projectId && (
        <JobSchedulePanel
          jobId={projectId}
          jobName={form.name}
          jobType={form.job_type}
          scopeOfWork={form.scope_of_work}
          scheduledDate={form.scheduled_date ?? ''}
          canEdit
        />
      )}

      {!isNew && tab === 'documents' && projectId && (
        <JobDocumentsPanel
          jobId={projectId}
          jobNumber={form.job_number}
          jobName={form.name}
          canManage
          canPurge={purgeDocs}
          canHold={holdDocs}
          canPin={pinDocs}
        />
      )}

      {!isNew && tab === 'photos' && projectId && (
        <div className="space-y-4">
          <Card className="p-5">
            <SectionHeader
              title="Job photos"
              subtitle="Same master library as Photos — filtered to this job"
              action={
                <Link
                  to={`/photos?job=${projectId}`}
                  className="text-sm font-semibold text-teal hover:underline"
                >
                  Open library
                </Link>
              }
            />
            <PhotoCapturePanel
              jobId={projectId}
              jobName={form.name}
              lockedJob
              defaultCategory="estimation"
              onUploaded={() => {
                if (remote) void refreshRemote()
              }}
            />
          </Card>
          {projectPhotos.length === 0 ? (
            <p className="text-sm text-ink-muted">No photos linked to this job yet.</p>
          ) : (
            <PhotoGallery
              photos={projectPhotos}
              groups={data.photoGroups ?? []}
              jobId={projectId}
              onPhotoClick={setLightbox}
            />
          )}
          <Lightbox
            photo={lightbox}
            photos={galleryPhotoOrder(projectPhotos, data.photoGroups ?? [], projectId)}
            onSelect={setLightbox}
            onClose={() => setLightbox(null)}
          />
        </div>
      )}

      {!isNew && tab === 'messages' && projectId && (
        <JobChatPanel jobId={projectId} jobName={form.name || 'this job'} />
      )}
    </div>
  )
}
