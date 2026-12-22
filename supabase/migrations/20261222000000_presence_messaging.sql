-- Internal messaging: direct threads and one chat per job.
-- Online presence uses Realtime and is not stored.

create or replace function public.is_office_role()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and active = true
      and app_role in (
        'admin',
        'general_manager',
        'operations_manager',
        'estimator',
        'office_manager',
        'bookkeeper',
        'project_manager',
        'project_coordinator',
        'project_engineer',
        'site_supervisor',
        'safety_officer'
      )
  );
$$;

create type public.conversation_kind as enum ('direct', 'job');

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind public.conversation_kind not null,
  project_id uuid references public.projects (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_kind_project check (
    (kind = 'job' and project_id is not null)
    or (kind = 'direct' and project_id is null)
  )
);

create unique index conversations_job_uidx
  on public.conversations (project_id)
  where kind = 'job';

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index conversation_members_user_idx on public.conversation_members (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint messages_body_not_blank check (length(btrim(body)) > 0),
  constraint messages_body_length check (char_length(body) <= 4000)
);

create index messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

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
      )
  );
$$;

create or replace function public.touch_conversation_updated_at()
returns trigger
language plpgsql
as $$
begin
  update public.conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

create trigger messages_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation_updated_at();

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

  insert into public.conversations (kind)
  values ('direct')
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
    insert into public.conversations (kind, project_id)
    values ('job', p_project_id)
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

grant execute on function public.get_or_create_direct_conversation(uuid) to authenticated;
grant execute on function public.get_or_create_job_conversation(uuid) to authenticated;
grant execute on function public.can_access_conversation(uuid) to authenticated;
grant execute on function public.is_office_role() to authenticated;

grant select on public.conversations to authenticated;
grant select on public.conversation_members to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, update on public.conversation_reads to authenticated;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.conversation_reads enable row level security;

create policy "conversations_select"
  on public.conversations for select
  to authenticated
  using (public.can_access_conversation(id));

create policy "conversation_members_select"
  on public.conversation_members for select
  to authenticated
  using (public.can_access_conversation(conversation_id));

create policy "messages_select"
  on public.messages for select
  to authenticated
  using (public.can_access_conversation(conversation_id));

create policy "messages_insert"
  on public.messages for insert
  to authenticated
  with check (
    author_id = auth.uid()
    and public.can_access_conversation(conversation_id)
  );

create policy "conversation_reads_select"
  on public.conversation_reads for select
  to authenticated
  using (user_id = auth.uid());

create policy "conversation_reads_upsert"
  on public.conversation_reads for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.can_access_conversation(conversation_id)
  );

create policy "conversation_reads_update"
  on public.conversation_reads for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and public.can_access_conversation(conversation_id)
  );

-- Presence: signed-in users can publish and receive "online now" on this topic.
-- The app only displays online status to office roles.
create policy "field_online_presence_read"
  on realtime.messages for select
  to authenticated
  using (
    (select realtime.topic()) = 'field-online'
    and realtime.messages.extension = 'presence'
  );

create policy "field_online_presence_write"
  on realtime.messages for insert
  to authenticated
  with check (
    (select realtime.topic()) = 'field-online'
    and realtime.messages.extension = 'presence'
  );

do $$
begin
  alter publication supabase_realtime add table public.messages;
exception
  when duplicate_object then null;
end $$;
