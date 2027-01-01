import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Camera,
  CheckSquare,
  ClipboardList,
  ExternalLink,
  Mail,
  MapPin,
  Navigation,
  Package,
  Phone,
  Plus,
} from 'lucide-react'
import { CustomerCommunicationViewModal } from '../components/CustomerCommunicationViewModal'
import { JobDocumentsPanel } from '../components/documents/JobDocumentsPanel'
import { JobChatPanel } from '../components/messages/JobChatPanel'
import { JobSchedulePanel } from '../components/schedule/JobSchedulePanel'
import { LocationDetailsModal } from '../components/LocationDetailsModal'
import { PhotoCapturePanel } from '../components/PhotoCapturePanel'
import { PhotoGallery } from '../components/PhotoGallery'
import { Button } from '../components/ui/Button'
import { Card, SectionHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Lightbox } from '../components/ui/Lightbox'
import { StatusBadge } from '../components/ui/StatusBadge'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../context/LocaleContext'
import { galleryPhotoOrder } from '../lib/photoGroups'
import { onJobCompletedDocuments } from '../lib/supabase/documents'
import {
  canManageJobDocuments,
  canPinJobDocuments,
  canPurgeDocuments,
  canSetDocumentLegalHold,
  canAccessCrm,
  canUploadJobSubmittals,
  canViewCustomerCommunication,
} from '../types/auth'
import { isSupabaseConfigured } from '../lib/supabase/client'
import {
  emailHref,
  formatDate,
  formatRelative,
  formatShortDate,
  formatTime,
  fullAddress,
  googleMapsPlaceUrl,
  hasMapCoords,
  phoneHref,
  staticMapPreviewUrl,
  localizedStatusLabel,
} from '../lib/utils'
import type {
  CommunicationMessageType,
  CommunicationPriority,
  CustomerCommunication,
  JobPhoto,
  JobStatus,
  MaterialStatus,
} from '../types'
import type { MessageKey } from '../i18n'

const COMM_MESSAGE_KEYS: Record<CommunicationMessageType, MessageKey> = {
  text: 'comm.text',
  email: 'comm.email',
  phone: 'comm.phone',
  other: 'comm.other',
}

const COMM_PRIORITY_KEYS: Record<CommunicationPriority, MessageKey> = {
  low: 'comm.low',
  normal: 'comm.normal',
  high: 'comm.high',
  urgent: 'comm.urgent',
}

const MATERIAL_STATUS_KEYS: Record<MaterialStatus, MessageKey> = {
  needed: 'material.needed',
  ordered: 'material.ordered',
  delivered: 'material.delivered',
  missing: 'material.missing',
}

const statusOptions: JobStatus[] = ['prospect', 'scheduled', 'in_progress', 'on_hold', 'completed']
const materialStatuses: MaterialStatus[] = ['needed', 'ordered', 'delivered', 'missing']

export function JobDetailPage() {
  const { jobId } = useParams()
  const {
    getJob,
    getContact,
    updateJobStatus,
    toggleChecklistItem,
    addNote,
    addMaterial,
    updateMaterialStatus,
    data,
    remote,
    refreshRemote,
  } = useApp()
  const { profile } = useAuth()
  const { t } = useLocale()
  const manageDocs = canManageJobDocuments(profile?.app_role)
  const purgeDocs = canPurgeDocuments(profile?.app_role)
  const holdDocs = canSetDocumentLegalHold(profile?.app_role)
  const uploadSubmittals = canUploadJobSubmittals(profile?.app_role)
  const pinDocs = canPinJobDocuments(profile?.app_role)
  const showCrm = canAccessCrm(profile?.app_role)
  const job = getJob(jobId ?? '')

  async function handleStatusChange(next: JobStatus) {
    if (!job) return
    updateJobStatus(job.id, next)
    if (next === 'completed' && manageDocs && isSupabaseConfigured()) {
      const archiveWorking = confirm(t('job.completeConfirm'))
      try {
        const result = await onJobCompletedDocuments(job.id, { archiveWorking })
        if (archiveWorking) {
          alert(
            t('job.retentionArchived', {
              updated: result.retentionUpdated,
              archived: result.archived,
            }),
          )
        } else {
          alert(t('job.retentionKept', { updated: result.retentionUpdated }))
        }
      } catch (e) {
        console.error(e)
        alert(e instanceof Error ? e.message : t('job.retentionFailed'))
      }
    }
  }
  const [noteText, setNoteText] = useState('')
  const [materialName, setMaterialName] = useState('')
  const [materialQty, setMaterialQty] = useState('')
  const [lightbox, setLightbox] = useState<JobPhoto | null>(null)
  const [directionsOpen, setDirectionsOpen] = useState(false)
  const [viewingComm, setViewingComm] = useState<CustomerCommunication | null>(null)

  const activity = useMemo(
    () =>
      data.activity
        .filter((a) => a.jobId === job?.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [data.activity, job?.id],
  )

  const photos = useMemo(
    () =>
      data.photos
        .filter((p) => p.jobId === job?.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [data.photos, job?.id],
  )

  const notes = useMemo(
    () => data.notes.filter((n) => n.jobId === job?.id),
    [data.notes, job?.id],
  )

  const communications = useMemo(
    () =>
      data.customerCommunications
        .filter(
          (c) =>
            c.jobId === job?.id &&
            canViewCustomerCommunication(profile?.app_role, c.visibility),
        )
        .sort((a, b) => {
          const byDate = b.communicatedOn.localeCompare(a.communicatedOn)
          if (byDate !== 0) return byDate
          return b.createdAt.localeCompare(a.createdAt)
        }),
    [data.customerCommunications, job?.id, profile?.app_role],
  )

  if (!job) {
    return (
      <EmptyState
        icon={<MapPin className="h-6 w-6" />}
        title={t('job.notFound')}
        description={t('job.notFoundHint')}
        action={
          <Link to="/jobs" className="text-sm font-semibold text-teal hover:underline">
            {t('job.back')}
          </Link>
        }
      />
    )
  }

  const primary = getContact(job.primaryContactId)
  const pm = getContact(job.projectManagerId)
  const supervisor = getContact(job.siteSupervisorId)
  const others = job.otherContactIds.map((id) => getContact(id)).filter(Boolean)
  const crew = job.assignedCrewIds.map((id) => getContact(id)).filter(Boolean)

  const contacts = [
    primary && { ...primary, label: t('job.primaryContact') },
    pm && { ...pm, label: t('job.projectManager') },
    supervisor && { ...supervisor, label: t('job.siteSupervisor') },
    ...others.map((c) => c && { ...c, label: c.role }),
  ].filter(Boolean) as Array<NonNullable<typeof primary> & { label: string }>

  return (
    <div className="space-y-8">
      <div className="animate-fade-up">
        <Link
          to="/jobs"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-teal"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('nav.myJobs')}
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal">
              {job.jobNumber}
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink">
              {job.name}
            </h1>
            <p className="mt-1 text-ink-muted">
              {job.customer} · {job.type}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <StatusBadge status={job.status} />
            {showCrm && job.status === 'prospect' && (
              <Link to={`/crm/jobs/${job.id}`}>
                <Button type="button" size="sm" variant="outline">
                  {t('job.openCrm')}
                </Button>
              </Link>
            )}
            <select
              value={job.status}
              onChange={(e) => void handleStatusChange(e.target.value as JobStatus)}
              className="h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm font-medium capitalize outline-none focus:border-teal-bright"
              aria-label={t('job.updateStatus')}
            >
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  {localizedStatusLabel(s)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="mt-4 max-w-2xl text-ink-muted">{job.description}</p>
        <p className="mt-2 text-sm text-ink-subtle">
          {t('job.scheduled', {
            date: formatDate(job.scheduledDate, { month: 'long', day: 'numeric', year: 'numeric' }),
            time: formatTime(job.startTime),
          })}
        </p>
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-2 animate-fade-up stagger-1">
        <Button onClick={() => setDirectionsOpen(true)}>
          <Navigation className="h-4 w-4" />
          {t('job.getDirections')}
        </Button>
        {primary && (
          <a href={phoneHref(primary.phone)}>
            <Button variant="outline">
              <Phone className="h-4 w-4" />
              {t('job.callSite')}
            </Button>
          </a>
        )}
        <Link to={`/photos?job=${job.id}`}>
          <Button variant="outline">
            <Camera className="h-4 w-4" />
            {t('job.addPhoto')}
          </Button>
        </Link>
        <Link to={`/log?job=${job.id}`}>
          <Button variant="outline">
            <ClipboardList className="h-4 w-4" />
            {t('job.addDailyNote')}
          </Button>
        </Link>
        <Link to={`/log?job=${job.id}&issue=1`}>
          <Button variant="outline">
            {t('job.reportIssue')}
          </Button>
        </Link>
      </div>

      {/* Location */}
      <section className="animate-fade-up stagger-2">
        <SectionHeader
          title={t('job.location')}
          action={
            <Button size="sm" variant="outline" onClick={() => setDirectionsOpen(true)}>
              {t('job.locationDetails')}
            </Button>
          }
        />
        <Card className="overflow-hidden">
          <div className="relative aspect-[16/9] w-full bg-charcoal-muted sm:aspect-[21/9]">
            {hasMapCoords(job) && staticMapPreviewUrl(job) ? (
              <iframe
                title={t('job.mapPreview')}
                src={staticMapPreviewUrl(job)!}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                <MapPin className="h-8 w-8 text-teal" />
                <p className="text-sm font-semibold text-white">{t('job.mapUnavailable')}</p>
                <p className="max-w-sm text-xs text-white/60">{t('job.mapMissing')}</p>
              </div>
            )}
            <a
              href={googleMapsPlaceUrl(job)}
              target="_blank"
              rel="noreferrer"
              className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-raised px-3 py-2 text-xs font-semibold text-teal shadow-sm"
            >
              {t('job.openMaps')}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          <div className="space-y-4 p-5">
            <div className="flex items-start gap-2 text-sm">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
              <div>
                <p className="font-bold text-ink">{fullAddress(job)}</p>
                <p className="mt-0.5 text-ink-muted">{job.entranceInfo}</p>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface px-4 py-3 dark:border-gold-line/25">
              <p className="text-sm font-bold text-ink">{t('job.parkingTip')}</p>
              <p className="mt-1 text-sm text-ink-muted">{job.parkingInstructions}</p>
            </div>
            <Button onClick={() => setDirectionsOpen(true)}>
              <Navigation className="h-4 w-4" />
              {t('job.getDirections')}
            </Button>
            <p className="text-xs text-ink-subtle">{t('job.directionsHint')}</p>
          </div>
        </Card>
      </section>

      {/* Contacts */}
      <section>
        <SectionHeader title={t('job.contacts')} />
        <div className="grid gap-3 sm:grid-cols-2">
          {contacts.map((c) => (
            <Card key={c.id + c.label} className="p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                {c.label}
              </p>
              <p className="mt-1 font-semibold text-ink">{c.name}</p>
              <p className="text-sm text-ink-muted">{c.role}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={phoneHref(c.phone)}>
                  <Button size="sm" variant="outline">
                    <Phone className="h-3.5 w-3.5" />
                    {c.phone}
                  </Button>
                </a>
                {c.email && (
                  <a href={emailHref(c.email)}>
                    <Button size="sm" variant="ghost">
                      <Mail className="h-3.5 w-3.5" />
                      {t('common.email')}
                    </Button>
                  </a>
                )}
              </div>
            </Card>
          ))}
        </div>
        {crew.length > 0 && (
          <p className="mt-3 text-sm text-ink-muted">
            {t('job.assignedCrew', { names: crew.map((c) => c!.name).join(', ') })}
          </p>
        )}
      </section>

      {/* Job info */}
      <section>
        <SectionHeader title={t('job.info')} />
        <div className="grid gap-3">
          <InfoCard title={t('job.scope')} body={job.scopeOfWork} />
          <InfoCard title={t('job.instructions')} body={job.importantInstructions} />
          <InfoCard title={t('job.requiredMaterials')} body={job.requiredMaterials} />
          <InfoCard title={t('job.safety')} body={job.safetyConsiderations} />
          <InfoCard title={t('job.siteNotes')} body={job.siteNotes} />
        </div>
      </section>

      <section>
        <JobSchedulePanel
          jobId={job.id}
          jobName={job.name}
          jobType={job.type}
          scopeOfWork={job.scopeOfWork}
          scheduledDate={job.scheduledDate}
          canEdit={showCrm}
        />
      </section>

      {/* Checklist */}
      <section>
        <SectionHeader title={t('job.checklist')} subtitle={t('job.checklistHint')} />
        <Card className="divide-y divide-border">
          {job.checklist.map((item) => (
            <label
              key={item.id}
              className="flex cursor-pointer items-center gap-3 px-5 py-3.5 hover:bg-surface"
            >
              <input
                type="checkbox"
                checked={item.completed}
                onChange={() => toggleChecklistItem(job.id, item.id)}
                className="h-5 w-5 rounded border-border-strong text-teal accent-teal"
              />
              <span
                className={
                  item.completed ? 'text-sm text-ink-subtle line-through' : 'text-sm font-medium text-ink'
                }
              >
                {item.label}
              </span>
              <CheckSquare className="ml-auto h-4 w-4 text-ink-subtle opacity-40" />
            </label>
          ))}
        </Card>
      </section>

      {/* Materials */}
      <section>
        <SectionHeader title={t('job.materials')} />
        <Card className="p-5">
          <ul className="space-y-3">
            {job.materials.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 last:border-0 last:pb-0"
              >
                <div className="flex items-start gap-2">
                  <Package className="mt-0.5 h-4 w-4 text-ink-subtle" />
                  <div>
                    <p className="text-sm font-semibold text-ink">{m.name}</p>
                    <p className="text-xs text-ink-muted">
                      {m.quantity}
                      {m.notes ? ` · ${m.notes}` : ''}
                    </p>
                  </div>
                </div>
                <select
                  value={m.status}
                  onChange={(e) =>
                    updateMaterialStatus(job.id, m.id, e.target.value as MaterialStatus)
                  }
                  className="h-9 rounded-lg border border-border bg-surface px-2 text-xs font-semibold capitalize"
                >
                  {materialStatuses.map((s) => (
                    <option key={s} value={s}>
                      {t(MATERIAL_STATUS_KEYS[s])}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          <form
            className="mt-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault()
              if (!materialName.trim()) return
              addMaterial(job.id, {
                name: materialName.trim(),
                quantity: materialQty.trim() || '1',
                status: 'needed',
              })
              setMaterialName('')
              setMaterialQty('')
            }}
          >
            <input
              value={materialName}
              onChange={(e) => setMaterialName(e.target.value)}
              placeholder={t('job.materialName')}
              className="h-11 flex-1 rounded-xl border border-border px-3 text-sm outline-none focus:border-teal-bright"
            />
            <input
              value={materialQty}
              onChange={(e) => setMaterialQty(e.target.value)}
              placeholder={t('job.qty')}
              className="h-11 w-full rounded-xl border border-border px-3 text-sm outline-none focus:border-teal-bright sm:w-24"
            />
            <Button type="submit" size="md" variant="outline">
              <Plus className="h-4 w-4" />
              {t('common.add')}
            </Button>
          </form>
        </Card>
      </section>

      {/* Document Library — Phase 1 (lives on the job; no global sidebar) */}
      <section>
        <JobDocumentsPanel
          jobId={job.id}
          jobNumber={job.jobNumber}
          jobName={job.name}
          canManage={manageDocs}
          fieldMode={!manageDocs}
          canPurge={purgeDocs}
          canHold={holdDocs}
          canUploadSubmittals={uploadSubmittals}
          canPin={pinDocs || manageDocs}
        />
      </section>

      {/* Customer communication (visibility-filtered) */}
      <section>
        <SectionHeader
          title={t('job.comms')}
          subtitle={t('job.commsHint')}
        />
        <Card className="divide-y divide-border">
          {communications.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-muted">{t('job.commsEmpty')}</p>
          ) : (
            communications.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-start justify-between gap-3 px-5 py-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-ink">
                      {c.recipientName}
                      <span className="ml-2 text-xs font-medium uppercase tracking-wider text-ink-muted">
                        {t(COMM_PRIORITY_KEYS[c.priority])}
                      </span>
                    </p>
                    <p className="text-xs text-ink-subtle">
                      {formatShortDate(c.communicatedOn)}
                      {c.communicatedAt
                        ? ` · ${formatTime(c.communicatedAt.slice(0, 5))}`
                        : ''}
                    </p>
                  </div>
                  <p className="text-xs text-ink-muted">
                    {t(COMM_MESSAGE_KEYS[c.messageType])}
                    {c.deviceType ? ` · ${c.deviceType}` : ''}
                    {' · '}
                    {t('job.from', { name: c.senderName })}
                  </p>
                  <p className="whitespace-pre-wrap text-sm text-ink line-clamp-3">{c.body}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setViewingComm(c)}
                >
                  {t('common.view')}
                </Button>
              </div>
            ))
          )}
        </Card>
        <CustomerCommunicationViewModal
          communication={viewingComm}
          onClose={() => setViewingComm(null)}
        />
      </section>

      {/* Notes */}
      <section>
        <SectionHeader title={t('job.notes')} subtitle={t('job.notesHint')} />
        <Card className="p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!noteText.trim()) return
              addNote(job.id, noteText)
              setNoteText('')
            }}
            className="space-y-3"
          >
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              rows={3}
              placeholder={t('job.notePlaceholder')}
              className="w-full rounded-xl border border-border px-3 py-3 text-sm outline-none focus:border-teal-bright"
            />
            <Button type="submit" disabled={!noteText.trim()}>
              {t('job.addNote')}
            </Button>
          </form>
          <ul className="mt-5 space-y-3">
            {notes.map((n) => {
              const author = getContact(n.authorId)
              return (
                <li key={n.id} className="rounded-xl bg-surface px-4 py-3">
                  <p className="text-sm text-ink">{n.content}</p>
                  <p className="mt-1 text-xs text-ink-subtle">
                    {author?.name ?? t('common.crew')} · {formatRelative(n.createdAt)}
                  </p>
                </li>
              )
            })}
          </ul>
        </Card>
      </section>

      <JobChatPanel jobId={job.id} jobName={job.name} />

      {/* Photos from master library for this job */}
      <section className="space-y-4">
        <SectionHeader
          title={t('job.photos')}
          subtitle={t('job.photosCount', { count: photos.length })}
          action={
            <Link
              to={`/photos?job=${job.id}`}
              className="text-sm font-semibold text-teal hover:underline"
            >
              {t('job.openLibrary')}
            </Link>
          }
        />
        <Card className="p-5">
          <PhotoCapturePanel
            jobId={job.id}
            jobName={job.name}
            lockedJob
            defaultCategory="progress"
            onUploaded={() => {
              if (remote) void refreshRemote()
            }}
          />
        </Card>
        {photos.length === 0 ? (
          <p className="text-sm text-ink-muted">
            {t('job.noPhotos')}
          </p>
        ) : (
          <PhotoGallery
            photos={photos}
            groups={data.photoGroups ?? []}
            jobId={job.id}
            onPhotoClick={setLightbox}
          />
        )}
      </section>

      {/* Activity */}
      <section>
        <SectionHeader title={t('job.activity')} subtitle={t('job.activityHint')} />
        <Card className="divide-y divide-border">
          {activity.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-muted">{t('job.noActivity')}</p>
          ) : (
            activity.map((item) => (
              <div key={item.id} className="flex justify-between gap-3 px-5 py-4">
                <div>
                  <p className="text-sm font-semibold text-ink">{item.title}</p>
                  <p className="mt-0.5 text-sm text-ink-muted">{item.body}</p>
                </div>
                <span className="shrink-0 text-xs text-ink-subtle">
                  {formatShortDate(item.createdAt)}
                </span>
              </div>
            ))
          )}
        </Card>
      </section>

      <Lightbox
        photo={lightbox}
        photos={galleryPhotoOrder(photos, data.photoGroups ?? [], job.id)}
        onSelect={setLightbox}
        onClose={() => setLightbox(null)}
      />
      <LocationDetailsModal
        job={directionsOpen ? job : null}
        onClose={() => setDirectionsOpen(false)}
      />
    </div>
  )
}

function InfoCard({ title, body }: { title: string; body: string }) {
  return (
    <Card className="p-5">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{body}</p>
    </Card>
  )
}
