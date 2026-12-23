import type {
  ChatMessage,
  Conversation,
  ConversationArchive,
  ConversationMember,
  ConversationRead,
  MessagingSnapshot,
} from '../../types'
import { notifyMessagePush } from '../push'
import { getSupabase } from './client'

function requireSupabase() {
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  return supabase
}

function missingMessagingSchema(message: string): boolean {
  return /conversations|conversation_members|conversation_reads|conversation_archives|messages|schema cache|does not exist/i.test(
    message,
  )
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
}): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    authorId: row.author_id,
    body: row.body,
    createdAt: row.created_at,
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
  ] = await Promise.all([
    supabase.from('conversations').select('*').order('updated_at', { ascending: false }),
    supabase.from('conversation_members').select('*'),
    supabase.from('messages').select('*').order('created_at', { ascending: true }).limit(2000),
    supabase.from('conversation_reads').select('*').eq('user_id', userId),
    supabase.from('conversation_archives').select('*').eq('user_id', userId),
  ])

  const firstError = conversationsError || membersError || messagesError || readsError || archivesError
  if (firstError) {
    if (missingMessagingSchema(firstError.message)) {
      throw new Error('Messaging is not available on this workspace yet.')
    }
    throw firstError
  }

  return {
    conversations: (conversations ?? []).map(rowToConversation),
    members: (members ?? []).map(
      (row: { conversation_id: string; user_id: string }): ConversationMember => ({
        conversationId: row.conversation_id,
        userId: row.user_id,
      }),
    ),
    messages: (messages ?? []).map(rowToMessage),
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
}): Promise<ChatMessage> {
  const supabase = requireSupabase()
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
  void notifyMessagePush(data.id)
  return rowToMessage(data)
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
