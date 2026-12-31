import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Upload } from 'lucide-react'
import { Button } from './ui/Button'
import { useApp } from '../context/AppContext'
import { useLocale } from '../context/LocaleContext'
import { groupsForJob } from '../lib/photoGroups'
import { isLikelyImageFile } from '../lib/supabase/photos'
import type { PhotoCategory } from '../types'
import type { MessageKey } from '../i18n'

const categories: Array<{ id: PhotoCategory; labelKey: MessageKey }> = [
  { id: 'before', labelKey: 'photo.before' },
  { id: 'estimation', labelKey: 'photo.estimation' },
  { id: 'progress', labelKey: 'photo.progress' },
  { id: 'after', labelKey: 'photo.after' },
  { id: 'issue', labelKey: 'photo.issue' },
]

const NEW_GROUP = '__new__'

const visuallyHiddenFileInput =
  'absolute h-px w-px overflow-hidden whitespace-nowrap border-0 p-0 opacity-0'
const fileInputStyle = {
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  margin: '-1px',
} as const

function batchPhotoName(base: string, index: number, total: number): string {
  const trimmed = base.trim()
  if (!trimmed) return ''
  if (total <= 1) return trimmed
  return `${trimmed} ${index + 1}`
}

/**
 * Capture/upload into the master photo library, always tagged to one job.
 * Job is required — that association is what makes the photo appear on the job.
 */
export function PhotoCapturePanel({
  jobId,
  jobName,
  lockedJob = false,
  defaultCategory = 'progress',
  onUploaded,
}: {
  jobId: string
  jobName?: string
  /** When true, user cannot change the job (e.g. capturing from job detail). */
  lockedJob?: boolean
  defaultCategory?: PhotoCategory
  onUploaded?: () => void
}) {
  const { data, addPhoto, createPhotoGroup } = useApp()
  const { t } = useLocale()
  const [selectedJobId, setSelectedJobId] = useState(jobId)
  const [category, setCategory] = useState<PhotoCategory>(defaultCategory)
  const [groupId, setGroupId] = useState('')
  const [newGroupName, setNewGroupName] = useState('')
  const [caption, setCaption] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)

  const activeJobId = lockedJob ? jobId : selectedJobId
  const activeJob = data.jobs.find((j) => j.id === activeJobId)
  const jobGroups = useMemo(
    () => groupsForJob(data.photoGroups ?? [], activeJobId),
    [data.photoGroups, activeJobId],
  )

  useEffect(() => {
    setSelectedJobId(jobId)
  }, [jobId])

  useEffect(() => {
    setGroupId('')
    setNewGroupName('')
  }, [activeJobId])

  async function resolveGroupId(): Promise<string | null> {
    if (!activeJobId) return null
    if (groupId === NEW_GROUP) {
      const created = await createPhotoGroup(activeJobId, newGroupName)
      return created.id
    }
    return groupId || null
  }

  async function handleFiles(files: FileList | null, input: HTMLInputElement | null) {
    if (!files?.length) return
    if (!activeJobId) {
      setError(t('photos.needJob'))
      return
    }
    if (groupId === NEW_GROUP && !newGroupName.trim()) {
      setError(t('photos.needGroupName'))
      return
    }
    setError(null)
    setNotice(null)
    setUploading(true)
    try {
      const resolvedGroupId = await resolveGroupId()
      const images = Array.from(files).filter(isLikelyImageFile)
      let saved = 0
      for (const [index, file] of images.entries()) {
        await addPhoto({
          jobId: activeJobId,
          file,
          category,
          caption: batchPhotoName(caption, index, images.length),
          groupId: resolvedGroupId,
        })
        saved += 1
      }
      if (saved === 0) {
        setError(t('photos.noImage'))
      } else {
        setCaption('')
        setNewGroupName('')
        if (groupId === NEW_GROUP && resolvedGroupId) setGroupId(resolvedGroupId)
        setNotice(
          t(saved === 1 ? 'photos.savedOne' : 'photos.savedMany', {
            count: saved,
            job: activeJob?.name ?? t('photos.thisJob'),
          }),
        )
        onUploaded?.()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('photos.uploadFailed'))
    } finally {
      setUploading(false)
      if (input) input.value = ''
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">{t('photos.captureHint')}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1.5 block font-semibold">{t('common.job')}</span>
          {lockedJob ? (
            <div className="flex h-11 items-center rounded-xl border border-gold-line/50 bg-teal-soft px-3 text-sm font-semibold text-teal">
              {jobName ?? activeJob?.name ?? t('photos.thisJob')}
            </div>
          ) : (
            <select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              className="h-11 w-full rounded-xl border border-border px-3"
            >
              <option value="">{t('photos.selectJob')}</option>
              {data.jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
            </select>
          )}
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-semibold">{t('photos.group')}</span>
          <select
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            disabled={!activeJobId}
            className="h-11 w-full rounded-xl border border-border px-3"
          >
            <option value="">{t('common.ungrouped')}</option>
            {jobGroups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
            <option value={NEW_GROUP}>{t('photos.newGroup')}</option>
          </select>
        </label>
      </div>

      {groupId === NEW_GROUP && (
        <label className="block text-sm">
          <span className="mb-1.5 block font-semibold">{t('photos.newGroupName')}</span>
          <input
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder={t('photos.groupPlaceholder')}
            className="h-11 w-full rounded-xl border border-border px-3"
          />
        </label>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1.5 block font-semibold">{t('photos.tag')}</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as PhotoCategory)}
            className="h-11 w-full rounded-xl border border-border px-3 capitalize"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {t(c.labelKey)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-semibold">{t('photos.name')}</span>
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={t('photos.namePlaceholder')}
            className="h-11 w-full rounded-xl border border-border px-3"
          />
        </label>
      </div>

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

      <div className="relative flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading || !activeJobId}
        >
          <Upload className="h-4 w-4" />
          {uploading ? t('photos.uploading') : t('photos.upload')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => cameraRef.current?.click()}
          disabled={uploading || !activeJobId}
        >
          <Camera className="h-4 w-4" />
          {t('photos.take')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,image/heic,image/heif,.heic,.heif"
          multiple
          className={visuallyHiddenFileInput}
          style={fileInputStyle}
          onChange={(e) => void handleFiles(e.target.files, e.target)}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className={visuallyHiddenFileInput}
          style={fileInputStyle}
          onChange={(e) => void handleFiles(e.target.files, e.target)}
        />
      </div>
    </div>
  )
}
