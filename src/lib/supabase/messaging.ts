import type {
  ChatMessage,
  Conversation,
  ConversationArchive,
  ConversationMember,
  ConversationRead,
  MessageAttachment,
  MessagingSnapshot,
} from '../../types'
import { notifyMessagePush } from '../push'
import { getSupabase } from './client'

export const MAX_MESSAGE_ATTACHMENTS = 5
export const MAX_MESSAGE_ATTACHMENT_BYTES = 25 * 1024 * 1024
export const MESSAGE_ATTACHMENT_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.heic,.heif,.gif,.txt,.csv'

const ATTACHMENT_BUCKET = 'message-attachments'

function requireSupabase() {
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  return supabase
}

function missingMessagingSchema(message: string): boolean {
  return /conversations|conversation_members|conversation_reads|conversation_archives|message_attachments|messages|schema cache|does not exist/i.test(
    message,
  )
}

function safeFileName(name: string): string {
  return name.replace(/[^\w.\-()+ ]+/g, '_').slice(0, 180) || 'document'
}

export function rowToAttachment(row: {
  id: string
  message_id: string
  conversation_id: string
  file_name: string
  mime_type: string
  size_bytes: number
  storage_path: string
  created_at: string
}): MessageAttachment {
  return {
    id: row.id,
    messageId: row.message_id,
    conversationId: row.conversation_id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    storagePath: row.storage_path,
    createdAt: row.created_at,
  }
}

export function validateMessageFiles(files: File[]): void {
  if (files.length > MAX_MESSAGE_ATTACHMENTS) {
    throw new Error(`You can attach up to ${MAX_MESSAGE_ATTACHMENTS} documents.`)
  }
  for (const file of files) {
    if (file.size > MAX_MESSAGE_ATTACHMENT_BYTES) {
      throw new Error(`${file.name} is larger than 25 MB.`)
    }
  }
}

export function rowToConversation(row: {
  id: string
  kind: 'direct' | 'job' | 'group'
  project_id: string | null
  title?: string | null
  created_by?: string | null
  archived_at?: string | null
  created_at: string
  updated_at: string
}): Conversation {
  return {
    id: row.id,
    kind: row.kind,
    projectId: row.project_id,
    title: row.title ?? null,
    createdBy: row.created_by ?? null,
    archivedAt: row.archived_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function rowToMessage(row: {
  id: string
  conversation_id: string
  author_id: string
  body: string
  created_at: string
  attachments?: MessageAttachment[]
}): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    authorId: row.author_id,
    body: row.body,
    createdAt: row.created_at,
    attachments: row.attachments ?? [],
  }
}

export async function loadRemoteMessaging(userId: string): Promise<MessagingSnapshot> {
  const supabase = requireSupabase()
  const [
    { data: conversations, error: conversationsError },
    { data: members, error: membersError },
    { data: messages, error: messagesError },
    { data: reads, error: readsError },
    { data: archives, error: archivesError },
    { data: attachments, error: attachmentsError },
  ] = await Promise.all([
    supabase.from('conversations').select('*').order('updated_at', { ascending: false }),
    supabase.from('conversation_members').select('*'),
    supabase.from('messages').select('*').order('created_at', { ascending: true }).limit(2000),
    supabase.from('conversation_reads').select('*').eq('user_id', userId),
    supabase.from('conversation_archives').select('*').eq('user_id', userId),
    supabase.from('message_attachments').select('*').order('created_at', { ascending: true }).limit(4000),
  ])

  const firstError =
    conversationsError || membersError || messagesError || readsError || archivesError || attachmentsError
  if (firstError) {
    if (missingMessagingSchema(firstError.message)) {
      throw new Error('Messaging is not available on this workspace yet.')
    }
    throw firstError
  }

  const attachmentsByMessage = new Map<string, MessageAttachment[]>()
  for (const row of attachments ?? []) {
    const attachment = rowToAttachment(row)
    const list = attachmentsByMessage.get(attachment.messageId) ?? []
    list.push(attachment)
    attachmentsByMessage.set(attachment.messageId, list)
  }

  return {
    conversations: (conversations ?? []).map(rowToConversation),
    members: (members ?? []).map(
      (row: { conversation_id: string; user_id: string }): ConversationMember => ({
        conversationId: row.conversation_id,
        userId: row.user_id,
      }),
    ),
    messages: (messages ?? []).map((row) =>
      rowToMessage({
        ...row,
        attachments: attachmentsByMessage.get(row.id) ?? [],
      }),
    ),
    reads: (reads ?? []).map(
      (row: {
        conversation_id: string
        user_id: string
        last_read_at: string
      }): ConversationRead => ({
        conversationId: row.conversation_id,
        userId: row.user_id,
        lastReadAt: row.last_read_at,
      }),
    ),
    archives: (archives ?? []).map(
      (row: {
        conversation_id: string
        user_id: string
        archived_at: string
      }): ConversationArchive => ({
        conversationId: row.conversation_id,
        userId: row.user_id,
        archivedAt: row.archived_at,
      }),
    ),
  }
}

export async function getOrCreateDirectConversation(otherUserId: string): Promise<string> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_or_create_direct_conversation', {
    p_other: otherUserId,
  })
  if (error) throw error
  if (!data) throw new Error('Could not open that conversation')
  return data as string
}

export async function getOrCreateJobConversation(projectId: string): Promise<string> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_or_create_job_conversation', {
    p_project_id: projectId,
  })
  if (error) throw error
  if (!data) throw new Error('Could not open this job chat')
  return data as string
}

export async function getOrCreateGroupConversation(): Promise<string> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_or_create_group_conversation')
  if (error) throw error
  if (!data) throw new Error('Could not open the crew chat')
  return data as string
}

export async function createRemoteGroupConversation(
  title: string,
  memberIds: string[],
): Promise<string> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('create_group_conversation', {
    p_title: title,
    p_member_ids: memberIds,
  })
  if (error) throw error
  if (!data) throw new Error('Could not create that group chat')
  return data as string
}

export async function renameRemoteGroupConversation(
  conversationId: string,
  title: string,
): Promise<string> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('rename_group_conversation', {
    p_conversation_id: conversationId,
    p_title: title,
  })
  if (error) throw error
  if (!data) throw new Error('Could not rename that group chat')
  return data
}

export async function setRemoteConversationArchived(
  conversationId: string,
  archived: boolean,
): Promise<void> {
  const supabase = requireSupabase()
  const { error } = await supabase.rpc('set_conversation_archived', {
    p_conversation_id: conversationId,
    p_archived: archived,
  })
  if (error) throw error
}

export async function sendRemoteMessage(input: {
  conversationId: string
  authorId: string
  body: string
  files?: File[]
}): Promise<ChatMessage> {
  const supabase = requireSupabase()
  const files = input.files ?? []
  validateMessageFiles(files)
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: input.conversationId,
      author_id: input.authorId,
      body: input.body,
    })
    .select('*')
    .single()
  if (error) throw error

  const attachments: MessageAttachment[] = []
  for (const file of files) {
    const storagePath = `${input.conversationId}/${data.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`
    const { error: uploadError } = await supabase.storage.from(ATTACHMENT_BUCKET).upload(storagePath, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    })
    if (uploadError) throw uploadError
    const { data: attachment, error: attachmentError } = await supabase
      .from('message_attachments')
      .insert({
        message_id: data.id,
        conversation_id: input.conversationId,
        file_name: file.name,
        mime_type: file.type || 'application/octet-stream',
        size_bytes: file.size,
        storage_path: storagePath,
      })
      .select('*')
      .single()
    if (attachmentError) throw attachmentError
    attachments.push(rowToAttachment(attachment))
  }

  void notifyMessagePush(data.id)
  return rowToMessage({ ...data, attachments })
}

export async function getMessageAttachmentUrl(storagePath: string): Promise<string> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.storage.from(ATTACHMENT_BUCKET).createSignedUrl(storagePath, 60 * 5)
  if (error) throw error
  if (!data?.signedUrl) throw new Error('Could not open that document')
  return data.signedUrl
}

export async function loadRemoteAttachmentsForMessage(messageId: string): Promise<MessageAttachment[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('message_attachments')
    .select('*')
    .eq('message_id', messageId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map(rowToAttachment)
}

export async function markRemoteRead(conversationId: string, userId: string): Promise<string> {
  const supabase = requireSupabase()
  const lastReadAt = new Date().toISOString()
  const { error } = await supabase.from('conversation_reads').upsert(
    {
      conversation_id: conversationId,
      user_id: userId,
      last_read_at: lastReadAt,
    },
    { onConflict: 'conversation_id,user_id' },
  )
  if (error) throw error
  return lastReadAt
}
