import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { LoaderCircle, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { groupsForJob, photoDisplayName } from '../../lib/photoGroups'
import type { JobPhoto } from '../../types'
import { Button } from './Button'
import { usePhotoUrl } from './PhotoThumb'

const NEW_GROUP = '__new__'

export function Lightbox({
  photo,
  onClose,
}: {
  photo: JobPhoto | null
  onClose: () => void
}) {
  const { data, updatePhoto, createPhotoGroup } = useApp()
  const livePhoto = photo ? (data.photos.find((item) => item.id === photo.id) ?? photo) : null
  const { url, loading } = usePhotoUrl(livePhoto ?? undefined)
  const [name, setName] = useState('')
  const [groupId, setGroupId] = useState('')
  const [newGroupName, setNewGroupName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const jobGroups = useMemo(
    () => (livePhoto ? groupsForJob(data.photoGroups ?? [], livePhoto.jobId) : []),
    [data.photoGroups, livePhoto],
  )

  useEffect(() => {
    if (!livePhoto) return
    setName(livePhoto.caption)
    setGroupId(livePhoto.groupId ?? '')
    setNewGroupName('')
    setError(null)
  }, [livePhoto?.id, livePhoto?.caption, livePhoto?.groupId])

  useEffect(() => {
    if (!photo) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [photo, onClose])

  if (!photo || !livePhoto || typeof document === 'undefined') return null

  const dirty =
    name.trim() !== livePhoto.caption.trim() ||
    (groupId === NEW_GROUP ? Boolean(newGroupName.trim()) : (groupId || null) !== livePhoto.groupId)

  async function saveDetails() {
    if (!livePhoto) return
    if (groupId === NEW_GROUP && !newGroupName.trim()) {
      setError('Enter a name for the new group.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      let nextGroupId = groupId || null
      if (groupId === NEW_GROUP) {
        const created = await createPhotoGroup(livePhoto.jobId, newGroupName)
        nextGroupId = created.id
        setGroupId(created.id)
        setNewGroupName('')
      }
      await updatePhoto(livePhoto.id, {
        caption: name,
        groupId: nextGroupId,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save photo details')
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={photoDisplayName(livePhoto)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onClose()
        }}
        className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
        aria-label="Close"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {url ? (
          <img
            src={url}
            alt={photoDisplayName(livePhoto)}
            className="mx-auto max-h-[65vh] w-auto max-w-full rounded-2xl object-contain"
          />
        ) : (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl bg-[#171717] px-6 text-center text-white/80">
            {loading ? (
              <>
                <LoaderCircle className="h-8 w-8 animate-spin text-[#d4af37]" />
                <p className="mt-3 text-sm">Loading photo…</p>
              </>
            ) : (
              <p className="text-sm">
                Photo unavailable. Try Reset Demo Data if this is a sample image.
              </p>
            )}
          </div>
        )}

        <div className="mt-4 space-y-3 rounded-2xl bg-white/10 p-4 text-white">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold">Photo name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name this photo"
                className="h-11 w-full rounded-xl border border-white/20 bg-black/30 px-3 text-white placeholder:text-white/50"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold">Group</span>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="h-11 w-full rounded-xl border border-white/20 bg-black/30 px-3 text-white"
              >
                <option value="">Ungrouped</option>
                {jobGroups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
                <option value={NEW_GROUP}>New group…</option>
              </select>
            </label>
          </div>
          {groupId === NEW_GROUP && (
            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold">New group name</span>
              <input
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Kitchen, Exterior, Punch list…"
                className="h-11 w-full rounded-xl border border-white/20 bg-black/30 px-3 text-white placeholder:text-white/50"
              />
            </label>
          )}
          {error && <p className="text-sm text-rose-200">{error}</p>}
          <div className="flex justify-end">
            <Button type="button" onClick={() => void saveDetails()} disabled={saving || !dirty}>
              {saving ? 'Saving…' : 'Save details'}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
