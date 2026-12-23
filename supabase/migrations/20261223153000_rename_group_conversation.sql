-- Let the person who started a group chat rename it.

create or replace function public.rename_group_conversation(
  p_conversation_id uuid,
  p_title text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_title text;
  conversation public.conversations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  select * into conversation
  from public.conversations
  where id = p_conversation_id;

  if conversation.id is null then
    raise exception 'Conversation not found';
  end if;
  if conversation.kind <> 'group' then
    raise exception 'Only group chats can be renamed';
  end if;
  if lower(btrim(coalesce(conversation.title, ''))) = 'everyone' then
    raise exception 'The Everyone chat cannot be renamed';
  end if;
  if conversation.created_by is distinct from auth.uid() then
    raise exception 'Only the person who started this group can rename it';
  end if;
  if not public.can_access_conversation(p_conversation_id) then
    raise exception 'You cannot open that conversation';
  end if;

  clean_title := btrim(coalesce(p_title, ''));
  if clean_title = '' then
    raise exception 'Name the group chat';
  end if;
  if char_length(clean_title) > 80 then
    raise exception 'Group name is too long';
  end if;
  if lower(clean_title) = 'everyone' then
    raise exception 'Choose a different group name';
  end if;

  update public.conversations
  set title = clean_title
  where id = p_conversation_id;

  return clean_title;
end;
$$;

grant execute on function public.rename_group_conversation(uuid, text) to authenticated;
