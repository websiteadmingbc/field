import { PhotoThumb } from './ui/PhotoThumb'
import { useLocale } from '../context/LocaleContext'
import { groupedPhotos, photoDisplayName } from '../lib/photoGroups'
import type { Job, JobPhoto, PhotoCategory, PhotoGroup } from '../types'
import type { MessageKey } from '../i18n'

const CATEGORY_KEYS: Record<PhotoCategory, MessageKey> = {
  before: 'photo.before',
  estimation: 'photo.estimation',
  progress: 'photo.progress',
  after: 'photo.after',
  issue: 'photo.issue',
}

export function PhotoGallery({
  photos,
  groups,
  jobId,
  getJob,
  onPhotoClick,
  showJobName = false,
}: {
  photos: JobPhoto[]
  groups: PhotoGroup[]
  jobId?: string
  getJob?: (id: string) => Job | undefined
  onPhotoClick: (photo: JobPhoto) => void
  showJobName?: boolean
}) {
  const { t } = useLocale()
  const sections = groupedPhotos(photos, groups, jobId)

  return (
    <div className="space-y-6">
      {sections.map((section) => (
        <section key={section.id} className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink">
              {section.name}
            </h3>
            <p className="text-xs text-ink-muted">
              {t(section.photos.length === 1 ? 'photos.countOne' : 'photos.countMany', {
                count: section.photos.length,
              })}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {section.photos.map((photo) => {
              const job = showJobName ? getJob?.(photo.jobId) : undefined
              return (
                <div key={photo.id} className="space-y-1.5">
                  <PhotoThumb photo={photo} onClick={() => onPhotoClick(photo)} />
                  <p className="truncate px-0.5 text-xs text-ink-muted">
                    <span className="font-medium text-ink">{photoDisplayName(photo)}</span>
                    <span> · {t(CATEGORY_KEYS[photo.category])}</span>
                    {job ? ` · ${job.name}` : ''}
                  </p>
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
