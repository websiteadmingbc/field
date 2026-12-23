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
        setError(err instanceof Error ? err.message : 'Could not load messages')
      } finally {
        setReady(true)
      }
      return
    }

    setSnapshot(loadDemoMessaging())
    setError(null)
    setReady(true)
  }, [remote, session?.user])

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
            title: conversation.title?.trim() || 'Group chat',
            subtitle: isEveryone ? 'Whole crew' : `Group · ${memberIds.length} people`,
            audience: isEveryone
              ? 'Everyone with a Britton Field account can read and reply'
              : memberNames.length > 0
                ? `Group chat · ${memberNames.join(', ')}`
                : 'Group chat · selected people',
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
            title: job?.name ?? 'Job chat',
            subtitle: job ? `${job.jobNumber} · Job chat` : 'Job chat',
            audience: job
              ? `Job chat · everyone who can open ${job.name}`
              : 'Job chat · everyone who can open this job',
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
          title: other?.name ?? 'Direct message',
          subtitle: other?.role ? `Direct · ${other.role}` : 'Direct message',
          audience: other
            ? `Direct message · only you and ${other.name}`
            : 'Direct message · only the two of you',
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
  }, [snapshot, userId, getContact, getJob])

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
      if (!userId) throw new Error('Sign in to send a message')
      if (otherUserId === userId) throw new Error('Choose another person to message')

      if (remote) {
        const id = await getOrCreateDirectConversation(otherUserId)
        await refresh()
        return id
      }

      const next = ensureDirectConversation(snapshot, userId, otherUserId)
      persistDemo(next.snapshot)
      return next.conversation.id
    },
    [userId, remote, refresh, snapshot, persistDemo],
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
      if (!cleanTitle) throw new Error('Name the group chat')
      if (!userId) throw new Error('Sign in to start a group chat')
      const others = memberIds.filter((id) => id !== userId)
      if (others.length === 0) throw new Error('Choose at least one other person for the group')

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
    [remote, refresh, snapshot, persistDemo, userId],
  )

  const renameGroupChat = useCallback(
    async (conversationId: string, title: string) => {
      const cleanTitle = title.trim()
      if (!cleanTitle) throw new Error('Name the group chat')
      if (cleanTitle.length > 80) throw new Error('Group name is too long')
      if (cleanTitle.toLowerCase() === 'everyone') throw new Error('Choose a different group name')
      if (!userId) throw new Error('Sign in to rename a group chat')
      const conversation = snapshot.conversations.find((item) => item.id === conversationId)
      if (!conversation || conversation.kind !== 'group') {
        throw new Error('Only group chats can be renamed')
      }
      if ((conversation.title ?? '').trim().toLowerCase() === 'everyone') {
        throw new Error('The Everyone chat cannot be renamed')
      }
      if (conversation.createdBy && conversation.createdBy !== userId) {
        throw new Error('Only the person who started this group can rename it')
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
    [userId, remote, snapshot, persistDemo],
  )

  const setArchived = useCallback(
    async (conversationId: string, archived: boolean) => {
      if (!userId) throw new Error('Sign in to archive a conversation')
      const conversation = snapshot.conversations.find((item) => item.id === conversationId)
      if (
        conversation &&
        conversation.kind !== 'job' &&
        conversation.createdBy &&
        conversation.createdBy !== userId
      ) {
        throw new Error('Only the person who started this conversation can archive it')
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
    [userId, remote, snapshot, persistDemo],
  )

  const sendMessage = useCallback(
    async (conversationId: string, body: string, files: File[] = []) => {
      const text = body.trim()
      if (!text && files.length === 0) return
      if (!userId) throw new Error('Sign in to send a message')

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
    [userId, remote, snapshot, persistDemo],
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
