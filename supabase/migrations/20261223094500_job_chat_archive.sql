-- Job chats are shared and often have no single originator, so anyone who can
-- open the job can archive or restore that job conversation.

create or replace function public.set_conversation_archived(
  p_conversation_id uuid,
  p_archived boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  originator uuid;
  conversation_kind public.conversation_kind;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not public.can_access_conversation(p_conversation_id) then
    raise exception 'You cannot update this conversation';
  end if;

  select created_by, kind
    into originator, conversation_kind
  from public.conversations
  where id = p_conversation_id;

  if conversation_kind is distinct from 'job'
     and (originator is null or originator <> auth.uid()) then
    raise exception 'Only the person who started this conversation can archive it';
  end if;

  if p_archived then
    update public.conversations
    set archived_at = now(),
        archived_by = auth.uid()
    where id = p_conversation_id;
  else
    update public.conversations
    set archived_at = null,
        archived_by = null
    where id = p_conversation_id;
  end if;
end;
$$;
