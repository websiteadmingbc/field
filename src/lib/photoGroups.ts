import { t } from '../i18n'
import type { JobPhoto, PhotoGroup } from '../types'

export const UNGROUPED_ID = 'ungrouped'

export function photoDisplayName(photo: Pick<JobPhoto, 'caption'>): string {
  return photo.caption.trim() || t('common.untitled')
}

export function normalizeGroupName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

export function findGroupByName(
  groups: PhotoGroup[],
  jobId: string,
  name: string,
): PhotoGroup | undefined {
  const needle = normalizeGroupName(name).toLowerCase()
  if (!needle) return undefined
  return groups.find(
    (group) => group.jobId === jobId && group.name.trim().toLowerCase() === needle,
  )
}

export function groupsForJob(groups: PhotoGroup[], jobId: string): PhotoGroup[] {
  return groups
    .filter((group) => group.jobId === jobId)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

export function groupedPhotos(
  photos: JobPhoto[],
  groups: PhotoGroup[],
  jobId?: string,
): Array<{ id: string; name: string; photos: JobPhoto[] }> {
  const scopedGroups = jobId ? groupsForJob(groups, jobId) : groups
  const byGroup = new Map<string, JobPhoto[]>()

  for (const photo of photos) {
    const key = photo.groupId ?? UNGROUPED_ID
    const list = byGroup.get(key) ?? []
    list.push(photo)
    byGroup.set(key, list)
  }

  const sections = scopedGroups
    .map((group) => ({
      id: group.id,
      name: group.name,
      photos: byGroup.get(group.id) ?? [],
    }))
    .filter((section) => section.photos.length > 0)

  const knownIds = new Set(scopedGroups.map((group) => group.id))
  const ungrouped = [
    ...(byGroup.get(UNGROUPED_ID) ?? []),
    ...photos.filter((photo) => photo.groupId && !knownIds.has(photo.groupId)),
  ]

  if (ungrouped.length > 0) {
    sections.push({ id: UNGROUPED_ID, name: t('common.ungrouped'), photos: ungrouped })
  }

  return sections
}

/** Gallery order: named groups first, Ungrouped last. */
export function galleryPhotoOrder(
  photos: JobPhoto[],
  groups: PhotoGroup[],
  jobId?: string,
): JobPhoto[] {
  return groupedPhotos(photos, groups, jobId).flatMap((section) => section.photos)
}
