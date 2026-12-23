-- Per-user conversation archive, plus one company-wide crew chat.

alter table public.conversations
  drop constraint if exists conversations_kind_project;

alter table public.conversations
  add constraint conversations_kind_project check (
    (kind = 'job' and project_id is not null)
    or (kind in ('direct', 'group') and project_id is null)
  );

create unique index if not exists conversations_group_uidx
  on public.conversations (kind)
  where kind = 'group';

create table if not exists public.conversation_archives (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  archived_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists conversation_archives_user_idx
  on public.conversation_archives (user_id);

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
          c.kind = 'direct'
          and exists (
            select 1
            from public.conversation_members m
            where m.conversation_id = c.id
              and m.user_id = auth.uid()
          )
        )
        or (
          c.kind = 'group'
          and exists (
            select 1
            from public.profiles p
            where p.id = auth.uid()
              and p.active = true
          )
        )
      )
  );
$$;

create or replace function public.sync_group_conversation_members(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.conversation_members (conversation_id, user_id)
  select p_conversation_id, p.id
  from public.profiles p
  where p.active = true
  on conflict do nothing;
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
  limit 1;

  if existing_id is null then
    begin
      insert into public.conversations (kind)
      values ('group')
      returning id into existing_id;
    exception
      when unique_violation then
        select id into existing_id
        from public.conversations
        where kind = 'group'
        limit 1;
    end;
  end if;

  perform public.sync_group_conversation_members(existing_id);
  return existing_id;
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
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not public.can_access_conversation(p_conversation_id) then
    raise exception 'You cannot update this conversation';
  end if;

  if p_archived then
    insert into public.conversation_archives (conversation_id, user_id, archived_at)
    values (p_conversation_id, auth.uid(), now())
    on conflict (conversation_id, user_id)
    do update set archived_at = excluded.archived_at;
  else
    delete from public.conversation_archives
    where conversation_id = p_conversation_id
      and user_id = auth.uid();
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
  delete from public.conversation_archives
  where conversation_id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_unarchive_conversation on public.messages;
create trigger messages_unarchive_conversation
  after insert on public.messages
  for each row execute function public.unarchive_conversation_on_message();

grant execute on function public.get_or_create_group_conversation() to authenticated;
grant execute on function public.set_conversation_archived(uuid, boolean) to authenticated;
grant execute on function public.sync_group_conversation_members(uuid) to authenticated;

grant select on public.conversation_archives to authenticated;

alter table public.conversation_archives enable row level security;

drop policy if exists "conversation_archives_select" on public.conversation_archives;
create policy "conversation_archives_select"
  on public.conversation_archives for select
  to authenticated
  using (user_id = auth.uid());
