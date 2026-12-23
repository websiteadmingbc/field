-- Named group chats, conversation originator, and originator-only archive.

alter table public.conversations
  add column if not exists title text,
  add column if not exists created_by uuid references public.profiles (id) on delete set null,
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles (id) on delete set null;

drop index if exists public.conversations_group_uidx;

update public.conversations
set title = 'Everyone'
where kind = 'group'
  and (title is null or btrim(title) = '');

update public.conversations c
set created_by = coalesce(
  (
    select m.author_id
    from public.messages m
    where m.conversation_id = c.id
    order by m.created_at
    limit 1
  ),
  (
    select cm.user_id
    from public.conversation_members cm
    where cm.conversation_id = c.id
    order by cm.created_at
    limit 1
  )
)
where c.created_by is null;

do $$
declare
  everyone_id uuid;
begin
  select id into everyone_id
  from public.conversations
  where kind = 'group'
    and title = 'Everyone'
  order by created_at
  limit 1;

  if everyone_id is not null then
    perform public.sync_group_conversation_members(everyone_id);
  end if;
end $$;

create or replace function public.can_access_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and (
        (
          c.kind = 'job'
          and public.can_view_project(c.project_id)
        )
        or (
          c.kind in ('direct', 'group')
          and exists (
            select 1
            from public.conversation_members m
            where m.conversation_id = c.id
              and m.user_id = auth.uid()
          )
        )
      )
  );
$$;

create or replace function public.get_or_create_direct_conversation(p_other uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_id uuid;
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if p_other is null or p_other = auth.uid() then
    raise exception 'Choose another person to message';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_other and active = true
  ) then
    raise exception 'That person is not available';
  end if;

  select c.id into existing_id
  from public.conversations c
  where c.kind = 'direct'
    and exists (
      select 1 from public.conversation_members m
      where m.conversation_id = c.id and m.user_id = auth.uid()
    )
    and exists (
      select 1 from public.conversation_members m
      where m.conversation_id = c.id and m.user_id = p_other
    )
    and (
      select count(*) from public.conversation_members m
      where m.conversation_id = c.id
    ) = 2
  limit 1;

  if existing_id is not null then
    return existing_id;
  end if;

  insert into public.conversations (kind, created_by)
  values ('direct', auth.uid())
  returning id into new_id;

  insert into public.conversation_members (conversation_id, user_id)
  values (new_id, auth.uid()), (new_id, p_other);

  return new_id;
end;
$$;

create or replace function public.get_or_create_job_conversation(p_project_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not public.can_view_project(p_project_id) then
    raise exception 'You cannot open this job chat';
  end if;

  select id into existing_id
  from public.conversations
  where kind = 'job' and project_id = p_project_id;

  if existing_id is not null then
    return existing_id;
  end if;

  begin
    insert into public.conversations (kind, project_id, created_by)
    values ('job', p_project_id, auth.uid())
    returning id into existing_id;
  exception
    when unique_violation then
      select id into existing_id
      from public.conversations
      where kind = 'job' and project_id = p_project_id;
  end;

  return existing_id;
end;
$$;

create or replace function public.create_group_conversation(
  p_title text,
  p_member_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
  member_id uuid;
  clean_title text;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  clean_title := btrim(coalesce(p_title, ''));
  if clean_title = '' then
    raise exception 'Name the group chat';
  end if;
  if char_length(clean_title) > 80 then
    raise exception 'Group name is too long';
  end if;

  insert into public.conversations (kind, title, created_by)
  values ('group', clean_title, auth.uid())
  returning id into new_id;

  insert into public.conversation_members (conversation_id, user_id)
  values (new_id, auth.uid());

  if p_member_ids is not null then
    foreach member_id in array p_member_ids
    loop
      if member_id is null or member_id = auth.uid() then
        continue;
      end if;
      if not exists (
        select 1 from public.profiles
        where id = member_id and active = true
      ) then
        raise exception 'One of those people is not available';
      end if;
      insert into public.conversation_members (conversation_id, user_id)
      values (new_id, member_id)
      on conflict do nothing;
    end loop;
  end if;

  if (
    select count(*) from public.conversation_members
    where conversation_id = new_id
  ) < 2 then
    raise exception 'Choose at least one other person for the group';
  end if;

  return new_id;
end;
$$;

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
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not public.can_access_conversation(p_conversation_id) then
    raise exception 'You cannot update this conversation';
  end if;

  select created_by into originator
  from public.conversations
  where id = p_conversation_id;

  if originator is null or originator <> auth.uid() then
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

create or replace function public.unarchive_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set archived_at = null,
      archived_by = null
  where id = new.conversation_id
    and archived_at is not null;

  delete from public.conversation_archives
  where conversation_id = new.conversation_id;

  return new;
end;
$$;

create or replace function public.get_or_create_group_conversation()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and active = true
  ) then
    raise exception 'Your account is not active';
  end if;

  select id into existing_id
  from public.conversations
  where kind = 'group'
    and title = 'Everyone'
  order by created_at
  limit 1;

  if existing_id is null then
    insert into public.conversations (kind, title, created_by)
    values ('group', 'Everyone', auth.uid())
    returning id into existing_id;
  end if;

  perform public.sync_group_conversation_members(existing_id);
  return existing_id;
end;
$$;

grant execute on function public.create_group_conversation(text, uuid[]) to authenticated;
grant execute on function public.get_or_create_group_conversation() to authenticated;
