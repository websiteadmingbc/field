-- NEW Prospect job status for bids, plus documents attached to chat messages.

alter type public.job_status add value if not exists 'prospect';

alter table public.messages
  drop constraint if exists messages_body_not_blank;

create table if not exists public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  file_name text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes integer not null default 0,
  storage_path text not null,
  created_at timestamptz not null default now(),
  constraint message_attachments_file_name_not_blank check (length(btrim(file_name)) > 0),
  constraint message_attachments_size_nonnegative check (size_bytes >= 0)
);

create index if not exists message_attachments_message_idx
  on public.message_attachments (message_id);

create index if not exists message_attachments_conversation_idx
  on public.message_attachments (conversation_id);

grant select, insert on public.message_attachments to authenticated;

alter table public.message_attachments enable row level security;

drop policy if exists "message_attachments_select" on public.message_attachments;
create policy "message_attachments_select"
  on public.message_attachments for select
  to authenticated
  using (public.can_access_conversation(conversation_id));

drop policy if exists "message_attachments_insert" on public.message_attachments;
create policy "message_attachments_insert"
  on public.message_attachments for insert
  to authenticated
  with check (
    public.can_access_conversation(conversation_id)
    and exists (
      select 1
      from public.messages m
      where m.id = message_id
        and m.conversation_id = conversation_id
        and m.author_id = auth.uid()
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'message-attachments',
  'message-attachments',
  false,
  26214400,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
    'image/gif',
    'text/plain',
    'text/csv',
    'application/octet-stream'
  ]
)
on conflict (id) do nothing;

-- Storage path: {conversation_id}/{message_id}/{filename}
drop policy if exists "message_attachments_storage_select" on storage.objects;
create policy "message_attachments_storage_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'message-attachments'
    and public.can_access_conversation((split_part(name, '/', 1))::uuid)
  );

drop policy if exists "message_attachments_storage_insert" on storage.objects;
create policy "message_attachments_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'message-attachments'
    and public.can_access_conversation((split_part(name, '/', 1))::uuid)
  );

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'message_attachments'
  ) then
    alter publication supabase_realtime add table public.message_attachments;
  end if;
end $$;
