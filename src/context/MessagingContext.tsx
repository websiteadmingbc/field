import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  appendDemoMessage,
  createGroupConversation,
  ensureDirectConversation,
  ensureJobConversation,
  loadDemoMessaging,
  markDemoRead,
  renameDemoGroupConversation,
  resetDemoMessaging,
  saveDemoMessaging,
  setDemoArchived,
} from '../lib/messagingStore'
import { getSupabase } from '../lib/supabase/client'
import {
  createRemoteGroupConversation,
  getOrCreateDirectConversation,
  getOrCreateGroupConversation,
  getOrCreateJobConversation,
  loadRemoteAttachmentsForMessage,
  loadRemoteMessaging,
  markRemoteRead,
  renameRemoteGroupConversation,
  rowToAttachment,
  rowToMessage,
  sendRemoteMessage,
  setRemoteConversationArchived,
} from '../lib/supabase/messaging'
import type { ChatMessage, Conversation, MessagingSnapshot } from '../types'
import { useApp } from './AppContext'
import { useAuth } from './AuthContext'
import { useLocale } from './LocaleContext'

export interface ConversationSummary extends Conversation {
  title: string
  subtitle: string
  audience: string
  lastMessage: ChatMessage | null
  unreadCount: number
  otherUserId: string | null
  archived: boolean
}

interface MessagingContextValue {
  ready: boolean
  error: string | null
  conversations: ConversationSummary[]
  unreadCount: number
  messagesFor: (conversationId: string) => ChatMessage[]
  openDirect: (otherUserId: string) => Promise<string>
  openJobChat: (projectId: string) => Promise<string>
  openGroupChat: () => Promise<string>
  createGroupChat: (title: string, memberIds: string[]) => Promise<string>
  renameGroupChat: (conversationId: string, title: string) => Promise<void>
  setArchived: (conversationId: string, archived: boolean) => Promise<void>
  sendMessage: (conversationId: string, body: string, files?: File[]) => Promise<void>
  markRead: (conversationId: string) => Promise<void>
  resetDemo: () => void
}

const MessagingContext = createContext<MessagingContextValue | null>(null)

const EMPTY: MessagingSnapshot = {
  conversations: [],
  members: [],
  messages: [],
  reads: [],
  archives: [],
}

function lastReadAt(snapshot: MessagingSnapshot, conversationId: string, userId: string): string | null {
  return (
    snapshot.reads.find((read) => read.conversationId === conversationId && read.userId === userId)
      ?.lastReadAt ?? null
  )
}

function unreadFor(
  snapshot: MessagingSnapshot,
  conversationId: string,
  userId: string,
): number {
  const readAt = lastReadAt(snapshot, conversationId, userId)
  return snapshot.messages.filter((message) => {
    if (message.conversationId !== conversationId) return false
    if (message.authorId === userId) return false
    if (!readAt) return true
    return message.createdAt > readAt
  }).length
}

export function MessagingProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const { t, locale } = useLocale()
  const { data, currentUser, getContact, getJob, remote } = useApp()
  const userId = currentUser?.id ?? session?.user?.id ?? data.currentUserId

  const [snapshot, setSnapshot] = useState<MessagingSnapshot>(EMPTY)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const snapshotRef = useRef(snapshot)
  snapshotRef.current = snapshot

  const persistDemo = useCallback((next: MessagingSnapshot) => {
    saveDemoMessaging(next)
    setSnapshot(next)
  }, [])

  const refresh = useCallback(async () => {
    if (remote && session?.user) {
      try {
        const next = await loadRemoteMessaging(session.user.id)
        setSnapshot(next)
        setError(null)
      } catch (err) {
        console.error(err)
        setError(err instanceof Error ? err.message : t('messages.loadFailed'))
      } finally {
        setReady(true)
      }
      return
    }

    setSnapshot(loadDemoMessaging())
    setError(null)
    setReady(true)
  }, [remote, session?.user, t])

  useEffect(() => {
    setReady(false)
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!remote || !session?.user) return
    const supabase = getSupabase()
    if (!supabase) return

    const channel = supabase
      .channel('field-messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const row = payload.new as {
            id: string
            conversation_id: string
            author_id: string
            body: string
            created_at: string
          }
          const message = rowToMessage(row)
          setSnapshot((prev) => {
            if (prev.messages.some((item) => item.id === message.id)) return prev
            const conversations = prev.conversations.some((item) => item.id === message.conversationId)
              ? prev.conversations.map((item) =>
                  item.id === message.conversationId
                    ? { ...item, updatedAt: message.createdAt, archivedAt: null }
                    : item,
                )
              : prev.conversations
            return {
              ...prev,
              messages: [...prev.messages, message],
              conversations,
              archives: prev.archives.filter(
                (archive) => archive.conversationId !== message.conversationId,
              ),
            }
          })
          if (
            !snapshotRef.current.conversations.some((item) => item.id === message.conversationId)
          ) {
            void refresh()
          } else {
            void loadRemoteAttachmentsForMessage(message.id)
              .then((attachments) => {
                if (attachments.length === 0) return
                setSnapshot((prev) => ({
                  ...prev,
                  messages: prev.messages.map((item) =>
                    item.id === message.id ? { ...item, attachments } : item,
                  ),
                }))
              })
              .catch(() => undefined)
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'message_attachments' },
        (payload) => {
          const attachment = rowToAttachment(
            payload.new as {
              id: string
              message_id: string
              conversation_id: string
              file_name: string
              mime_type: string
              size_bytes: number
              storage_path: string
              created_at: string
            },
          )
          setSnapshot((prev) => ({
            ...prev,
            messages: prev.messages.map((item) => {
              if (item.id !== attachment.messageId) return item
              if (item.attachments.some((existing) => existing.id === attachment.id)) return item
              return { ...item, attachments: [...item.attachments, attachment] }
            }),
          }))
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [remote, session?.user?.id, refresh])

  const conversations = useMemo<ConversationSummary[]>(() => {
    return snapshot.conversations
      .map((conversation) => {
        const thread = snapshot.messages
          .filter((message) => message.conversationId === conversation.id)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        const lastMessage = thread[thread.length - 1] ?? null
        const unreadCount = unreadFor(snapshot, conversation.id, userId)
        const archived = Boolean(conversation.archivedAt)

        if (conversation.kind === 'group') {
          const memberIds = snapshot.members
            .filter((member) => member.conversationId === conversation.id)
            .map((member) => member.userId)
          const memberNames = memberIds
            .map((id) => getContact(id)?.name)
            .filter((name): name is string => Boolean(name))
          const isEveryone = (conversation.title ?? '').trim().toLowerCase() === 'everyone'
          return {
            ...conversation,
            title: conversation.title?.trim() || t('messages.groupChat'),
            subtitle: isEveryone
              ? t('messages.wholeCrew')
              : t('messages.groupPeople', { count: memberIds.length }),
            audience: isEveryone
              ? t('messages.everyoneAudience')
              : memberNames.length > 0
                ? t('messages.groupAudience', { names: memberNames.join(', ') })
                : t('messages.groupSelected'),
            lastMessage,
            unreadCount,
            otherUserId: null,
            archived,
          }
        }

        if (conversation.kind === 'job') {
          const job = conversation.projectId ? getJob(conversation.projectId) : undefined
          return {
            ...conversation,
            title: job?.name ?? t('messages.jobChat'),
            subtitle: job ? t('messages.jobSubtitle', { number: job.jobNumber }) : t('messages.jobChat'),
            audience: job
              ? t('messages.jobAudience', { job: job.name })
              : t('messages.jobAudienceFallback'),
            lastMessage,
            unreadCount,
            otherUserId: null,
            archived,
          }
        }

        const otherId =
          snapshot.members.find(
            (member) => member.conversationId === conversation.id && member.userId !== userId,
          )?.userId ?? null
        const other = otherId ? getContact(otherId) : undefined
        return {
          ...conversation,
          title: other?.name ?? t('messages.directMessage'),
          subtitle: other?.role
            ? t('messages.directRole', { role: other.role })
            : t('messages.directMessage'),
          audience: other
            ? t('messages.directAudience', { name: other.name })
            : t('messages.directAudienceFallback'),
          lastMessage,
          unreadCount,
          otherUserId: otherId,
          archived,
        }
      })
      .sort((a, b) => {
        if (a.kind === 'group' && b.kind !== 'group') return -1
        if (b.kind === 'group' && a.kind !== 'group') return 1
        return b.updatedAt.localeCompare(a.updatedAt)
      })
  }, [snapshot, userId, getContact, getJob, t, locale])

  const unreadCount = useMemo(
    () =>
      conversations.reduce(
        (sum, conversation) => sum + (conversation.archived ? 0 : conversation.unreadCount),
        0,
      ),
    [conversations],
  )

  const messagesFor = useCallback(
    (conversationId: string) =>
      snapshot.messages
        .filter((message) => message.conversationId === conversationId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [snapshot.messages],
  )

  const openDirect = useCallback(
    async (otherUserId: string) => {
      if (!userId) throw new Error(t('messages.signInToSend'))
      if (otherUserId === userId) throw new Error(t('messages.chooseOther'))

      if (remote) {
        const id = await getOrCreateDirectConversation(otherUserId)
        await refresh()
        return id
      }

      const next = ensureDirectConversation(snapshot, userId, otherUserId)
      persistDemo(next.snapshot)
      return next.conversation.id
    },
    [userId, remote, refresh, snapshot, persistDemo, t],
  )

  const openJobChat = useCallback(
    async (projectId: string) => {
      if (remote) {
        const id = await getOrCreateJobConversation(projectId)
        await refresh()
        return id
      }

      const next = ensureJobConversation(snapshot, projectId, userId)
      persistDemo(next.snapshot)
      return next.conversation.id
    },
    [remote, refresh, snapshot, persistDemo, userId],
  )

  const openGroupChat = useCallback(async () => {
    if (remote) {
      const id = await getOrCreateGroupConversation()
      await refresh()
      return id
    }

    const existing = snapshot.conversations.find(
      (conversation) => conversation.kind === 'group' && conversation.title === 'Everyone',
    )
    if (existing) return existing.id

    const memberIds = data.contacts.filter((contact) => contact.isCrew).map((contact) => contact.id)
    const next = createGroupConversation(snapshot, {
      title: 'Everyone',
      createdBy: userId ?? data.currentUserId,
      memberIds,
    })
    persistDemo(next.snapshot)
    return next.conversation.id
  }, [remote, refresh, snapshot, persistDemo, data.contacts, data.currentUserId, userId])

  const createGroupChat = useCallback(
    async (title: string, memberIds: string[]) => {
      const cleanTitle = title.trim()
      if (!cleanTitle) throw new Error(t('messages.nameGroup'))
      if (!userId) throw new Error(t('messages.signInGroup'))
      const others = memberIds.filter((id) => id !== userId)
      if (others.length === 0) throw new Error(t('messages.choosePerson'))

      if (remote) {
        const id = await createRemoteGroupConversation(cleanTitle, others)
        await refresh()
        return id
      }

      const next = createGroupConversation(snapshot, {
        title: cleanTitle,
        createdBy: userId,
        memberIds: others,
      })
      persistDemo(next.snapshot)
      return next.conversation.id
    },
    [remote, refresh, snapshot, persistDemo, userId, t],
  )

  const renameGroupChat = useCallback(
    async (conversationId: string, title: string) => {
      const cleanTitle = title.trim()
      if (!cleanTitle) throw new Error(t('messages.nameGroup'))
      if (cleanTitle.length > 80) throw new Error(t('messages.nameTooLong'))
      if (cleanTitle.toLowerCase() === 'everyone') throw new Error(t('messages.differentName'))
      if (!userId) throw new Error(t('messages.signInRename'))
      const conversation = snapshot.conversations.find((item) => item.id === conversationId)
      if (!conversation || conversation.kind !== 'group') {
        throw new Error(t('messages.renameGroupOnly'))
      }
      if ((conversation.title ?? '').trim().toLowerCase() === 'everyone') {
        throw new Error(t('messages.everyoneLocked'))
      }
      if (conversation.createdBy && conversation.createdBy !== userId) {
        throw new Error(t('messages.renameOwnerOnly'))
      }

      if (remote) {
        const nextTitle = await renameRemoteGroupConversation(conversationId, cleanTitle)
        setSnapshot((prev) => ({
          ...prev,
          conversations: prev.conversations.map((item) =>
            item.id === conversationId ? { ...item, title: nextTitle } : item,
          ),
        }))
        return
      }

      persistDemo(renameDemoGroupConversation(snapshot, conversationId, userId, cleanTitle))
    },
    [userId, remote, snapshot, persistDemo, t],
  )

  const setArchived = useCallback(
    async (conversationId: string, archived: boolean) => {
      if (!userId) throw new Error(t('messages.signInArchive'))
      const conversation = snapshot.conversations.find((item) => item.id === conversationId)
      if (
        conversation &&
        conversation.kind !== 'job' &&
        conversation.createdBy &&
        conversation.createdBy !== userId
      ) {
        throw new Error(t('messages.archiveOwnerOnly'))
      }
      if (remote) {
        await setRemoteConversationArchived(conversationId, archived)
        setSnapshot((prev) => ({
          ...prev,
          conversations: prev.conversations.map((item) =>
            item.id === conversationId
              ? { ...item, archivedAt: archived ? new Date().toISOString() : null }
              : item,
          ),
        }))
        return
      }
      persistDemo(setDemoArchived(snapshot, conversationId, userId, archived))
    },
    [userId, remote, snapshot, persistDemo, t],
  )

  const sendMessage = useCallback(
    async (conversationId: string, body: string, files: File[] = []) => {
      const text = body.trim()
      if (!text && files.length === 0) return
      if (!userId) throw new Error(t('messages.signInToSend'))

      if (remote) {
        const message = await sendRemoteMessage({
          conversationId,
          authorId: userId,
          body: text,
          files,
        })
        setSnapshot((prev) => {
          if (prev.messages.some((item) => item.id === message.id)) return prev
          return {
            ...prev,
            messages: [...prev.messages, message],
            conversations: prev.conversations.map((conversation) =>
              conversation.id === conversationId
                ? { ...conversation, updatedAt: message.createdAt, archivedAt: null }
                : conversation,
            ),
            archives: prev.archives.filter((archive) => archive.conversationId !== conversationId),
          }
        })
        await markRemoteRead(conversationId, userId)
        setSnapshot((prev) => ({
          ...prev,
          reads: [
            ...prev.reads.filter((read) => read.conversationId !== conversationId),
            { conversationId, userId, lastReadAt: message.createdAt },
          ],
        }))
        return
      }

      persistDemo(
        markDemoRead(
          appendDemoMessage(snapshot, { conversationId, authorId: userId, body: text, files }),
          conversationId,
          userId,
        ),
      )
    },
    [userId, remote, snapshot, persistDemo, t],
  )

  const markRead = useCallback(
    async (conversationId: string) => {
      if (!userId) return
      if (remote) {
        const lastRead = await markRemoteRead(conversationId, userId)
        setSnapshot((prev) => ({
          ...prev,
          reads: [
            ...prev.reads.filter((read) => read.conversationId !== conversationId),
            { conversationId, userId, lastReadAt: lastRead },
          ],
        }))
        return
      }
      persistDemo(markDemoRead(snapshot, conversationId, userId))
    },
    [userId, remote, snapshot, persistDemo],
  )

  const resetDemo = useCallback(() => {
    if (remote) return
    setSnapshot(resetDemoMessaging())
  }, [remote])

  const value = useMemo<MessagingContextValue>(
    () => ({
      ready,
      error,
      conversations,
      unreadCount,
      messagesFor,
      openDirect,
      openJobChat,
      openGroupChat,
      createGroupChat,
      renameGroupChat,
      setArchived,
      sendMessage,
      markRead,
      resetDemo,
    }),
    [
      ready,
      error,
      conversations,
      unreadCount,
      messagesFor,
      openDirect,
      openJobChat,
      openGroupChat,
      createGroupChat,
      renameGroupChat,
      setArchived,
      sendMessage,
      markRead,
      resetDemo,
    ],
  )

  return <MessagingContext.Provider value={value}>{children}</MessagingContext.Provider>
}

export function useMessaging(): MessagingContextValue {
  const ctx = useContext(MessagingContext)
  if (!ctx) throw new Error('useMessaging must be used within MessagingProvider')
  return ctx
}
