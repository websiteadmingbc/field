import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { loadAppData, resetDemoData, saveAppData, seedDemoPhotoBlobs } from '../lib/storage'
import { savePhotoBlob } from '../lib/idb'
import { statusLabel, uid, todayISO } from '../lib/utils'
import { getSupabase } from '../lib/supabase/client'
import { loadRemoteAppData } from '../lib/supabase/loadAppData'
import { extensionForImage, guessImageContentType } from '../lib/supabase/photos'
import { createRemotePhotoGroup, updateRemotePhoto } from '../lib/supabase/photoLibrary'
import { findGroupByName, normalizeGroupName } from '../lib/photoGroups'
import {
  createCustomerCommunication,
  deleteCustomerCommunication as remoteDeleteCustomerCommunication,
  updateCustomerCommunication,
} from '../lib/supabase/customerCommunications'
import { addProjectNotice, updateProjectStatus as remoteUpdateStatus } from '../lib/supabase/projects'
import { useAuth } from './AuthContext'
import type {
  AppData,
  AppNotification,
  CommunicationMessageType,
  CommunicationPriority,
  CommunicationVisibility,
  CustomerCommunication,
  DailyLog,
  Contact,
  Job,
  JobNote,
  JobPhoto,
  JobStatus,
  LogStatus,
  MaterialItem,
  MaterialStatus,
  PhotoCategory,
  PhotoGroup,
} from '../types'

export type CustomerCommunicationInput = Partial<CustomerCommunication> & {
  jobId: string
  recipientName: string
  senderName: string
  body: string
}

interface AppContextValue {
  data: AppData
  ready: boolean
  remote: boolean
  currentUser: AppData['contacts'][number] | undefined
  unreadCount: number
  getJob: (id: string) => Job | undefined
  getContact: (id: string) => AppData['contacts'][number] | undefined
  updateJobStatus: (jobId: string, status: JobStatus) => void
  addLocalJob: (job: Job, contact?: Contact) => void
  toggleChecklistItem: (jobId: string, itemId: string) => void
  addMaterial: (jobId: string, item: Omit<MaterialItem, 'id'>) => void
  updateMaterialStatus: (jobId: string, materialId: string, status: MaterialStatus) => void
  addNote: (jobId: string, content: string) => void
  saveDailyLog: (log: Partial<DailyLog> & { jobId: string }, status: LogStatus) => string
  deleteDailyLog: (logId: string) => void
  saveCustomerCommunication: (input: CustomerCommunicationInput) => Promise<string>
  deleteCustomerCommunication: (id: string) => Promise<void>
  addPhoto: (input: {
    jobId: string
    file: File
    category: PhotoCategory
    caption: string
    groupId?: string | null
  }) => Promise<string>
  createPhotoGroup: (jobId: string, name: string) => Promise<PhotoGroup>
  updatePhoto: (
    photoId: string,
    patch: { caption?: string; groupId?: string | null },
  ) => Promise<void>
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  pushNotification: (input: Omit<AppNotification, 'id' | 'createdAt' | 'read'> & { id?: string }) => void
  resetDemo: () => Promise<void>
  refreshRemote: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const { configured, session, profile } = useAuth()
  const remote = Boolean(configured && session?.user)

  const [data, setData] = useState<AppData>(() => loadAppData())
  const [ready, setReady] = useState(false)

  const refreshRemote = useCallback(async () => {
    if (!session?.user) return
    const remoteData = await loadRemoteAppData(session.user.id)
    setData(remoteData)
  }, [session?.user])

  useEffect(() => {
    let cancelled = false

    ;(async () => {
      if (remote && session?.user) {
        try {
          const remoteData = await loadRemoteAppData(session.user.id)
          if (!cancelled) {
            setData(remoteData)
            setReady(true)
          }
        } catch (err) {
          console.error(err)
          if (!cancelled) setReady(true)
        }
        return
      }

      // Demo / local POC mode
      const local = loadAppData()
      await seedDemoPhotoBlobs(local)
      if (!cancelled) {
        setData(local)
        setReady(true)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [remote, session?.user?.id])

  useEffect(() => {
    if (ready && !remote) saveAppData(data)
  }, [data, ready, remote])

  const persist = useCallback((updater: (prev: AppData) => AppData) => {
    setData(updater)
  }, [])

  const currentUser = useMemo(() => {
    if (remote && profile) {
      return (
        data.contacts.find((c) => c.id === profile.id) ?? {
          id: profile.id,
          name: profile.full_name,
          role: profile.title || profile.app_role,
          phone: profile.phone ?? '',
          email: profile.email,
          isCrew: true,
        }
      )
    }
    return data.contacts.find((c) => c.id === data.currentUserId)
  }, [data.contacts, data.currentUserId, remote, profile])

  const unreadCount = useMemo(
    () => data.notifications.filter((n) => !n.read).length,
    [data.notifications],
  )

  const getJob = useCallback((id: string) => data.jobs.find((j) => j.id === id), [data.jobs])
  const getContact = useCallback(
    (id: string) => data.contacts.find((c) => c.id === id),
    [data.contacts],
  )

  const addLocalJob = useCallback(
    (job: Job, contact?: Contact) => {
      if (remote) return
      persist((prev) => ({
        ...prev,
        jobs: [job, ...prev.jobs.filter((item) => item.id !== job.id)],
        contacts: contact
          ? [contact, ...prev.contacts.filter((item) => item.id !== contact.id)]
          : prev.contacts,
      }))
    },
    [persist, remote],
  )

  const updateJobStatus = useCallback(
    (jobId: string, status: JobStatus) => {
      if (remote) {
        void remoteUpdateStatus(jobId, status)
          .then(() => refreshRemote())
          .catch((err) => console.error(err))
      }
      persist((prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, status } : j)),
        activity: [
          {
            id: uid('act'),
            jobId,
            type: 'status',
            title: 'Status updated',
            body: `Job marked ${statusLabel(status)}`,
            createdAt: new Date().toISOString(),
            authorId: prev.currentUserId,
          },
          ...prev.activity,
        ],
      }))
    },
    [persist, remote, refreshRemote],
  )

  const toggleChecklistItem = useCallback(
    (jobId: string, itemId: string) => {
      persist((prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) => {
          if (j.id !== jobId) return j
          return {
            ...j,
            checklist: j.checklist.map((c) =>
              c.id === itemId ? { ...c, completed: !c.completed } : c,
            ),
          }
        }),
      }))
    },
    [persist],
  )

  const addMaterial = useCallback(
    (jobId: string, item: Omit<MaterialItem, 'id'>) => {
      persist((prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) =>
          j.id === jobId
            ? { ...j, materials: [...j.materials, { ...item, id: uid('mat') }] }
            : j,
        ),
        activity: [
          {
            id: uid('act'),
            jobId,
            type: 'material',
            title: 'Material recorded',
            body: `${item.name} — ${item.status}`,
            createdAt: new Date().toISOString(),
            authorId: prev.currentUserId,
          },
          ...prev.activity,
        ],
      }))
    },
    [persist],
  )

  const updateMaterialStatus = useCallback(
    (jobId: string, materialId: string, status: MaterialStatus) => {
      persist((prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) => {
          if (j.id !== jobId) return j
          return {
            ...j,
            materials: j.materials.map((m) => (m.id === materialId ? { ...m, status } : m)),
          }
        }),
      }))
    },
    [persist],
  )

  const addNote = useCallback(
    (jobId: string, content: string) => {
      const trimmed = content.trim()
      if (remote) {
        void addProjectNotice(jobId, trimmed)
          .then(() => refreshRemote())
          .catch((err) => console.error(err))
      }

      const note: JobNote = {
        id: uid('note'),
        jobId,
        content: trimmed,
        authorId: data.currentUserId,
        createdAt: new Date().toISOString(),
      }
      const notif: AppNotification = {
        id: uid('notif'),
        type: 'note',
        title: 'New note added',
        body: trimmed.slice(0, 120),
        jobId,
        createdAt: note.createdAt,
        read: false,
      }
      persist((prev) => ({
        ...prev,
        notes: [note, ...prev.notes],
        notifications: [notif, ...prev.notifications],
        jobs: prev.jobs.map((j) =>
          j.id === jobId ? { ...j, notices: [trimmed, ...j.notices] } : j,
        ),
        activity: [
          {
            id: uid('act'),
            jobId,
            type: 'note',
            title: 'Note added',
            body: trimmed,
            createdAt: note.createdAt,
            authorId: prev.currentUserId,
          },
          ...prev.activity,
        ],
      }))
    },
    [data.currentUserId, persist, remote, refreshRemote],
  )

  const saveDailyLog = useCallback(
    (log: Partial<DailyLog> & { jobId: string }, status: LogStatus) => {
      const now = new Date().toISOString()
      const logId = log.id ?? uid('log')

      if (remote) {
        const supabase = getSupabase()
        if (supabase && session?.user) {
          const payload = {
            project_id: log.jobId,
            author_id: session.user.id,
            log_date: log.date ?? todayISO(),
            work_completed: log.workCompleted ?? '',
            materials_used: log.materialsUsed ?? '',
            issues: log.issues ?? '',
            notes_for_next: log.notesForNext ?? '',
            status,
          }
          void (async () => {
            const result = log.id
              ? await supabase.from('daily_logs').update(payload).eq('id', log.id)
              : await supabase.from('daily_logs').insert(payload)
            if (result.error) throw result.error
            await refreshRemote()
          })().catch((err) => console.error(err))
        }
      }

      persist((prev) => {
        const existing = log.id ? prev.dailyLogs.find((l) => l.id === log.id) : undefined
        const next: DailyLog = {
          id: logId,
          jobId: log.jobId,
          date: log.date ?? todayISO(),
          workCompleted: log.workCompleted ?? '',
          materialsUsed: log.materialsUsed ?? '',
          issues: log.issues ?? '',
          notesForNext: log.notesForNext ?? '',
          photoIds: log.photoIds ?? existing?.photoIds ?? [],
          status,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          authorId: prev.currentUserId,
        }

        const dailyLogs = existing
          ? prev.dailyLogs.map((l) => (l.id === existing.id ? next : l))
          : [next, ...prev.dailyLogs]

        const activity =
          status === 'submitted'
            ? [
                {
                  id: uid('act'),
                  jobId: next.jobId,
                  type: 'log' as const,
                  title: 'Daily log submitted',
                  body: next.workCompleted.slice(0, 140) || 'Log submitted',
                  createdAt: now,
                  authorId: prev.currentUserId,
                },
                ...prev.activity,
              ]
            : prev.activity

        return { ...prev, dailyLogs, activity }
      })

      return logId
    },
    [persist, remote, session?.user, refreshRemote],
  )

  const deleteDailyLog = useCallback(
    (logId: string) => {
      if (remote) {
        const supabase = getSupabase()
        void (async () => {
          if (!supabase) return
          const { error } = await supabase.from('daily_logs').delete().eq('id', logId)
          if (error) throw error
          await refreshRemote()
        })().catch((err) => console.error(err))
      }
      persist((prev) => ({
        ...prev,
        dailyLogs: prev.dailyLogs.filter((l) => l.id !== logId),
      }))
    },
    [persist, remote, refreshRemote],
  )

  const saveCustomerCommunication = useCallback(
    async (input: CustomerCommunicationInput) => {
      const now = new Date().toISOString()
      const messageType: CommunicationMessageType = input.messageType ?? 'phone'
      const priority: CommunicationPriority = input.priority ?? 'normal'
      const visibility: CommunicationVisibility = input.visibility ?? 'all'
      const communicatedOn = input.communicatedOn ?? todayISO()
      const communicatedAt = input.communicatedAt ?? null
      const deviceType = input.deviceType ?? ''

      if (remote) {
        if (!session?.user) throw new Error('Not signed in')
        const payload = {
          project_id: input.jobId,
          recipient_name: input.recipientName,
          sender_name: input.senderName,
          communicated_on: communicatedOn,
          communicated_at: communicatedAt,
          device_type: deviceType,
          message_type: messageType,
          priority,
          visibility,
          body: input.body,
          author_id: session.user.id,
        }
        const saved = input.id
          ? await updateCustomerCommunication(input.id, payload)
          : await createCustomerCommunication(payload)
        await refreshRemote()
        return saved.id
      }

      const id = input.id ?? uid('comm')
      persist((prev) => {
        const existing = input.id
          ? prev.customerCommunications.find((c) => c.id === input.id)
          : undefined
        const next: CustomerCommunication = {
          id,
          jobId: input.jobId,
          recipientName: input.recipientName,
          senderName: input.senderName,
          communicatedOn,
          communicatedAt,
          deviceType,
          messageType,
          priority,
          visibility,
          body: input.body,
          authorId: prev.currentUserId,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        }
        const customerCommunications = existing
          ? prev.customerCommunications.map((c) => (c.id === existing.id ? next : c))
          : [next, ...prev.customerCommunications]
        return { ...prev, customerCommunications }
      })
      return id
    },
    [persist, remote, session?.user, refreshRemote],
  )

  const deleteCustomerCommunication = useCallback(
    async (id: string) => {
      if (remote) {
        await remoteDeleteCustomerCommunication(id)
        await refreshRemote()
        return
      }
      persist((prev) => ({
        ...prev,
        customerCommunications: prev.customerCommunications.filter((c) => c.id !== id),
      }))
    },
    [persist, remote, refreshRemote],
  )

  const addPhoto = useCallback(
    async (input: {
      jobId: string
      file: File
      category: PhotoCategory
      caption: string
      groupId?: string | null
    }) => {
      const groupId = input.groupId ?? null
      if (remote) {
        const supabase = getSupabase()
        if (!supabase || !session?.user) throw new Error('Not signed in')
        const id = crypto.randomUUID()
        const ext = extensionForImage(input.file)
        const contentType = guessImageContentType(input.file)
        const storagePath = `${input.jobId}/${id}.${ext}`
        const { error: uploadError } = await supabase.storage
          .from('job-photos')
          .upload(storagePath, input.file, { contentType, upsert: false })
        if (uploadError) {
          throw new Error(uploadError.message || 'Photo upload failed')
        }
        const { error: insertError } = await supabase.from('photos').insert({
          id,
          project_id: input.jobId,
          author_id: session.user.id,
          category: input.category,
          caption: input.caption,
          group_id: groupId,
          storage_path: storagePath,
        })
        if (insertError) {
          throw new Error(insertError.message || 'Could not save photo record')
        }
        await refreshRemote()
        return id
      }

      const id = uid('photo')
      await savePhotoBlob(id, input.file)
      const photo: JobPhoto = {
        id,
        jobId: input.jobId,
        category: input.category,
        caption: input.caption,
        groupId,
        createdAt: new Date().toISOString(),
        authorId: data.currentUserId,
        blobKey: id,
      }
      persist((prev) => ({
        ...prev,
        photos: [photo, ...prev.photos],
        activity: [
          {
            id: uid('act'),
            jobId: input.jobId,
            type: 'photo',
            title: 'Photo added',
            body: input.caption || `${input.category} photo`,
            createdAt: photo.createdAt,
            authorId: prev.currentUserId,
          },
          ...prev.activity,
        ],
      }))
      return id
    },
    [data.currentUserId, persist, remote, session?.user, refreshRemote],
  )

  const createPhotoGroup = useCallback(
    async (jobId: string, name: string) => {
      const trimmed = normalizeGroupName(name)
      if (!trimmed) throw new Error('Enter a group name')

      const existing = findGroupByName(data.photoGroups ?? [], jobId, trimmed)
      if (existing) return existing

      if (remote) {
        if (!session?.user) throw new Error('Not signed in')
        try {
          const created = await createRemotePhotoGroup({
            jobId,
            name: trimmed,
            createdBy: session.user.id,
          })
          await refreshRemote()
          return created
        } catch (err) {
          const message = err instanceof Error ? err.message : ''
          if (/duplicate|unique/i.test(message)) {
            await refreshRemote()
            const raced = findGroupByName(
              (await loadRemoteAppData(session.user.id)).photoGroups,
              jobId,
              trimmed,
            )
            if (raced) return raced
          }
          throw err instanceof Error ? err : new Error('Could not create photo group')
        }
      }

      const group: PhotoGroup = {
        id: uid('group'),
        jobId,
        name: trimmed,
        createdBy: data.currentUserId,
        createdAt: new Date().toISOString(),
      }
      persist((prev) => ({
        ...prev,
        photoGroups: [...(prev.photoGroups ?? []), group],
      }))
      return group
    },
    [data.currentUserId, data.photoGroups, persist, remote, session?.user, refreshRemote],
  )

  const updatePhoto = useCallback(
    async (photoId: string, patch: { caption?: string; groupId?: string | null }) => {
      const nextCaption = patch.caption !== undefined ? patch.caption.trim() : undefined
      if (remote) {
        await updateRemotePhoto(photoId, {
          ...(nextCaption !== undefined ? { caption: nextCaption } : {}),
          ...(patch.groupId !== undefined ? { group_id: patch.groupId } : {}),
        })
        await refreshRemote()
        return
      }

      persist((prev) => ({
        ...prev,
        photos: prev.photos.map((photo) =>
          photo.id === photoId
            ? {
                ...photo,
                caption: nextCaption !== undefined ? nextCaption : photo.caption,
                groupId: patch.groupId !== undefined ? patch.groupId : photo.groupId,
              }
            : photo,
        ),
      }))
    },
    [persist, remote, refreshRemote],
  )

  const markNotificationRead = useCallback(
    (id: string) => {
      persist((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === id ? { ...n, read: true } : n,
        ),
      }))
    },
    [persist],
  )

  const markAllNotificationsRead = useCallback(() => {
    persist((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }))
  }, [persist])

  const pushNotification = useCallback(
    (input: Omit<AppNotification, 'id' | 'createdAt' | 'read'> & { id?: string }) => {
      const notif: AppNotification = {
        id: input.id ?? uid('notif'),
        type: input.type,
        title: input.title,
        body: input.body,
        jobId: input.jobId,
        createdAt: new Date().toISOString(),
        read: false,
      }
      persist((prev) => ({
        ...prev,
        notifications: [notif, ...prev.notifications],
      }))
    },
    [persist],
  )

  const resetDemo = useCallback(async () => {
    if (remote) return
    const fresh = await resetDemoData()
    setData(fresh)
  }, [remote])

  const value: AppContextValue = {
    data,
    ready,
    remote,
    currentUser,
    unreadCount,
    getJob,
    getContact,
    updateJobStatus,
    addLocalJob,
    toggleChecklistItem,
    addMaterial,
    updateMaterialStatus,
    addNote,
    saveDailyLog,
    deleteDailyLog,
    saveCustomerCommunication,
    deleteCustomerCommunication,
    addPhoto,
    createPhotoGroup,
    updatePhoto,
    markNotificationRead,
    markAllNotificationsRead,
    pushNotification,
    resetDemo,
    refreshRemote,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
