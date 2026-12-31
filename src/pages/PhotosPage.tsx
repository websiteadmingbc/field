import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ImageIcon } from 'lucide-react'
import { PhotoCapturePanel } from '../components/PhotoCapturePanel'
import { PhotoGallery } from '../components/PhotoGallery'
import { Card, SectionHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Lightbox } from '../components/ui/Lightbox'
import { useApp } from '../context/AppContext'
import { useLocale } from '../context/LocaleContext'
import { galleryPhotoOrder, groupsForJob, UNGROUPED_ID } from '../lib/photoGroups'
import { cn } from '../lib/utils'
import type { JobPhoto, PhotoCategory } from '../types'
import type { MessageKey } from '../i18n'

const categories: Array<{ id: PhotoCategory | 'all'; labelKey: MessageKey }> = [
  { id: 'all', labelKey: 'common.all' },
  { id: 'before', labelKey: 'photo.before' },
  { id: 'estimation', labelKey: 'photo.estimation' },
  { id: 'progress', labelKey: 'photo.progress' },
  { id: 'after', labelKey: 'photo.after' },
  { id: 'issue', labelKey: 'photo.issue' },
]

export function PhotosPage() {
  const { data, getJob, refreshRemote, remote } = useApp()
  const { t } = useLocale()
  const [params, setParams] = useSearchParams()
  const jobFilter = params.get('job') ?? 'all'
  const [category, setCategory] = useState<PhotoCategory | 'all'>('all')
  const [groupFilter, setGroupFilter] = useState<string>('all')
  const [lightbox, setLightbox] = useState<JobPhoto | null>(null)

  const uploadJobId = jobFilter !== 'all' ? jobFilter : data.jobs[0]?.id ?? ''
  const uploadJob = getJob(uploadJobId)
  const jobGroups = useMemo(
    () => (jobFilter === 'all' ? [] : groupsForJob(data.photoGroups ?? [], jobFilter)),
    [data.photoGroups, jobFilter],
  )

  const photos = useMemo(() => {
    return data.photos
      .filter((p) => (jobFilter === 'all' ? true : p.jobId === jobFilter))
      .filter((p) => (category === 'all' ? true : p.category === category))
      .filter((p) => {
        if (jobFilter === 'all' || groupFilter === 'all') return true
        if (groupFilter === UNGROUPED_ID) return !p.groupId
        return p.groupId === groupFilter
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [data.photos, jobFilter, category, groupFilter])

  return (
    <div className="space-y-8">
      <header className="animate-fade-up">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">{t('photos.title')}</h1>
        <p className="mt-1 text-ink-muted">{t('photos.subtitle')}</p>
      </header>

      <Card className="relative p-5 animate-fade-up stagger-1">
        <SectionHeader title={t('photos.add')} subtitle={t('photos.addHint')} />
        <PhotoCapturePanel
          jobId={uploadJobId}
          jobName={uploadJob?.name}
          lockedJob={jobFilter !== 'all'}
          defaultCategory={jobFilter !== 'all' ? 'progress' : 'before'}
          onUploaded={() => {
            if (uploadJobId) setParams({ job: uploadJobId })
            if (remote) void refreshRemote()
          }}
        />
      </Card>

      <div className="space-y-3 animate-fade-up stagger-2">
        <div className="flex flex-wrap gap-2">
          <select
            value={jobFilter}
            onChange={(e) => {
              setGroupFilter('all')
              setParams(e.target.value === 'all' ? {} : { job: e.target.value })
            }}
            className="h-10 rounded-xl border border-border bg-surface-raised px-3 text-sm font-semibold"
          >
            <option value="all">{t('photos.allJobs')}</option>
            {data.jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={cn(
                'rounded-full px-3.5 py-2 text-sm font-semibold transition',
                category === c.id
                  ? 'bg-teal-fill text-on-teal'
                  : 'border border-gold-line/40 bg-surface-raised text-ink-muted',
              )}
            >
              {t(c.labelKey)}
            </button>
          ))}
        </div>

        {jobFilter !== 'all' && (
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: t('photos.allGroups') },
              ...jobGroups.map((group) => ({ id: group.id, label: group.name })),
              { id: UNGROUPED_ID, label: t('common.ungrouped') },
            ].map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => setGroupFilter(group.id)}
                className={cn(
                  'rounded-full px-3.5 py-2 text-sm font-semibold transition',
                  groupFilter === group.id
                    ? 'bg-teal-fill text-on-teal'
                    : 'border border-gold-line/40 bg-surface-raised text-ink-muted',
                )}
              >
                {group.label}
              </button>
            ))}
          </div>
        )}

        {photos.length === 0 ? (
          <EmptyState
            icon={<ImageIcon className="h-6 w-6" />}
            title={t('photos.none')}
            description={t('photos.noneHint')}
          />
        ) : (
          <PhotoGallery
            photos={photos}
            groups={data.photoGroups ?? []}
            jobId={jobFilter === 'all' ? undefined : jobFilter}
            getJob={getJob}
            showJobName={jobFilter === 'all'}
            onPhotoClick={setLightbox}
          />
        )}
      </div>

      <Lightbox
        photo={lightbox}
        photos={galleryPhotoOrder(
          photos,
          data.photoGroups ?? [],
          jobFilter === 'all' ? undefined : jobFilter,
        )}
        onSelect={setLightbox}
        onClose={() => setLightbox(null)}
      />
    </div>
  )
}
