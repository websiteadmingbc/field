import type {
  ChatMessage,
  Conversation,
  ConversationMember,
  ConversationRead,
  MessageAttachment,
  MessagingSnapshot,
} from '../types'
import { uid } from './utils'

const STORAGE_KEY = 'britton-field-messages'

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
}

export function createDemoMessaging(): MessagingSnapshot {
  const dmId = 'conv-dm-1'
  const jobId = 'conv-job-1'
  const dmAt = isoHoursAgo(3)
  const jobAt = isoHoursAgo(1.5)

  const conversations: Conversation[] = [
    {
      id: dmId,
      kind: 'direct',
      projectId: null,
      title: null,
      createdBy: 'crew-2',
      archivedAt: null,
      createdAt: isoHoursAgo(26),
      updatedAt: dmAt,
    },
    {
      id: jobId,
      kind: 'job',
      projectId: 'job-1',
      title: null,
      createdBy: 'crew-1',
      archivedAt: null,
      createdAt: isoHoursAgo(20),
      updatedAt: jobAt,
    },
  ]

  const members: ConversationMember[] = [
    { conversationId: dmId, userId: 'crew-1' },
    { conversationId: dmId, userId: 'crew-2' },
  ]

  const messages: ChatMessage[] = [
    {
      id: 'msg-1',
      conversationId: dmId,
      authorId: 'crew-2',
      body: 'Can you confirm the kitchen cabinet delivery window for tomorrow?',
      createdAt: isoHoursAgo(5),
      attachments: [],
    },
    {
      id: 'msg-2',
      conversationId: dmId,
      authorId: 'crew-1',
      body: 'Yes — vendor said 8:30 to 10. I will be on site.',
      createdAt: dmAt,
      attachments: [],
    },
    {
      id: 'msg-3',
      conversationId: jobId,
      authorId: 'crew-6',
      body: 'Punch list photos are in the library. Let’s walk the patio before lunch.',
      createdAt: isoHoursAgo(4),
      attachments: [],
    },
    {
      id: 'msg-4',
      conversationId: jobId,
      authorId: 'crew-2',
      body: 'Copy. Crew is wrapping the island this morning.',
      createdAt: jobAt,
      attachments: [],
    },
  ]

  const reads: ConversationRead[] = [
    { conversationId: dmId, userId: 'crew-1', lastReadAt: isoHoursAgo(6) },
    { conversationId: jobId, userId: 'crew-1', lastReadAt: isoHoursAgo(6) },
  ]

  return { conversations, members, messages, reads, archives: [] }
}

export function loadDemoMessaging(): MessagingSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDemoMessaging()
    const parsed = JSON.parse(raw) as MessagingSnapshot
    return {
      conversations: (parsed.conversations ?? []).map((conversation) => ({
        ...conversation,
        title: conversation.title ?? null,
        createdBy: conversation.createdBy ?? null,
        archivedAt:
          conversation.archivedAt ??
          parsed.archives?.find((archive) => archive.conversationId === conversation.id)?.archivedAt ??
          null,
      })),
      members: parsed.members ?? [],
      messages: (parsed.messages ?? []).map((message) => ({
        ...message,
        attachments: message.attachments ?? [],
      })),
      reads: parsed.reads ?? [],
      archives: parsed.archives ?? [],
    }
  } catch {
    return createDemoMessaging()
  }
}

export function saveDemoMessaging(snapshot: MessagingSnapshot): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
}

export function resetDemoMessaging(): MessagingSnapshot {
  const next = createDemoMessaging()
  saveDemoMessaging(next)
  return next
}

export function findDirectConversation(
  snapshot: MessagingSnapshot,
  userId: string,
  otherId: string,
): Conversation | undefined {
  return snapshot.conversations.find((conversation) => {
    if (conversation.kind !== 'direct') return false
    const memberIds = snapshot.members
      .filter((member) => member.conversationId === conversation.id)
      .map((member) => member.userId)
    return memberIds.includes(userId) && memberIds.includes(otherId) && memberIds.length === 2
  })
}

export function ensureDirectConversation(
  snapshot: MessagingSnapshot,
  userId: string,
  otherId: string,
): { snapshot: MessagingSnapshot; conversation: Conversation } {
  const existing = findDirectConversation(snapshot, userId, otherId)
  if (existing) return { snapshot, conversation: existing }

  const now = new Date().toISOString()
  const conversation: Conversation = {
    id: uid('conv'),
    kind: 'direct',
    projectId: null,
    title: null,
    createdBy: userId,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  }
  return {
    conversation,
    snapshot: {
      ...snapshot,
      conversations: [conversation, ...snapshot.conversations],
      members: [
        ...snapshot.members,
        { conversationId: conversation.id, userId },
        { conversationId: conversation.id, userId: otherId },
      ],
    },
  }
}

export function createGroupConversation(
  snapshot: MessagingSnapshot,
  input: { title: string; createdBy: string; memberIds: string[] },
): { snapshot: MessagingSnapshot; conversation: Conversation } {
  const now = new Date().toISOString()
  const conversation: Conversation = {
    id: uid('conv'),
    kind: 'group',
    projectId: null,
    title: input.title.trim(),
    createdBy: input.createdBy,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  }
  const memberIds = Array.from(new Set([input.createdBy, ...input.memberIds]))
  return {
    conversation,
    snapshot: {
      ...snapshot,
      conversations: [conversation, ...snapshot.conversations],
      members: [
        ...snapshot.members,
        ...memberIds.map((userId) => ({ conversationId: conversation.id, userId })),
      ],
    },
  }
}

export function ensureJobConversation(
  snapshot: MessagingSnapshot,
  projectId: string,
  createdBy: string | null = null,
): { snapshot: MessagingSnapshot; conversation: Conversation } {
  const existing = snapshot.conversations.find(
    (conversation) => conversation.kind === 'job' && conversation.projectId === projectId,
  )
  if (existing) return { snapshot, conversation: existing }

  const now = new Date().toISOString()
  const conversation: Conversation = {
    id: uid('conv'),
    kind: 'job',
    projectId,
    title: null,
    createdBy,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  }
  return {
    conversation,
    snapshot: {
      ...snapshot,
      conversations: [conversation, ...snapshot.conversations],
    },
  }
}

export function appendDemoMessage(
  snapshot: MessagingSnapshot,
  input: { conversationId: string; authorId: string; body: string; files?: File[] },
): MessagingSnapshot {
  const now = new Date().toISOString()
  const messageId = uid('msg')
  const attachments: MessageAttachment[] = (input.files ?? []).map((file) => ({
    id: uid('att'),
    messageId,
    conversationId: input.conversationId,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    storagePath: '',
    createdAt: now,
    localUrl: URL.createObjectURL(file),
  }))
  const message: ChatMessage = {
    id: messageId,
    conversationId: input.conversationId,
    authorId: input.authorId,
    body: input.body,
    createdAt: now,
    attachments,
  }
  return {
    ...snapshot,
    messages: [...snapshot.messages, message],
    conversations: snapshot.conversations.map((conversation) =>
      conversation.id === input.conversationId
        ? { ...conversation, updatedAt: now, archivedAt: null }
        : conversation,
    ),
    archives: snapshot.archives.filter((archive) => archive.conversationId !== input.conversationId),
  }
}

export function renameDemoGroupConversation(
  snapshot: MessagingSnapshot,
  conversationId: string,
  userId: string,
  title: string,
): MessagingSnapshot {
  const cleanTitle = title.trim()
  return {
    ...snapshot,
    conversations: snapshot.conversations.map((conversation) => {
      if (conversation.id !== conversationId) return conversation
      if (conversation.kind !== 'group') return conversation
      if ((conversation.title ?? '').trim().toLowerCase() === 'everyone') return conversation
      if (conversation.createdBy && conversation.createdBy !== userId) return conversation
      return { ...conversation, title: cleanTitle }
    }),
  }
}

export function setDemoArchived(
  snapshot: MessagingSnapshot,
  conversationId: string,
  userId: string,
  archived: boolean,
): MessagingSnapshot {
  return {
    ...snapshot,
    conversations: snapshot.conversations.map((conversation) => {
      if (conversation.id !== conversationId) return conversation
      if (
        conversation.kind !== 'job' &&
        conversation.createdBy &&
        conversation.createdBy !== userId
      ) {
        return conversation
      }
      return {
        ...conversation,
        archivedAt: archived ? new Date().toISOString() : null,
      }
    }),
  }
}

export function markDemoRead(
  snapshot: MessagingSnapshot,
  conversationId: string,
  userId: string,
): MessagingSnapshot {
  const now = new Date().toISOString()
  const existing = snapshot.reads.find(
    (read) => read.conversationId === conversationId && read.userId === userId,
  )
  if (existing) {
    return {
      ...snapshot,
      reads: snapshot.reads.map((read) =>
        read.conversationId === conversationId && read.userId === userId
          ? { ...read, lastReadAt: now }
          : read,
      ),
    }
  }
  return {
    ...snapshot,
    reads: [...snapshot.reads, { conversationId, userId, lastReadAt: now }],
  }
}
