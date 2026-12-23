-- Home Screen message push: device subscriptions and send-on-insert.

create extension if not exists pg_net with schema extensions;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

create table if not exists public.message_push_deliveries (
  message_id uuid primary key references public.messages (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
alter table public.message_push_deliveries enable row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own"
  on public.push_subscriptions for select
  using (user_id = auth.uid());

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own"
  on public.push_subscriptions for insert
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own"
  on public.push_subscriptions for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own"
  on public.push_subscriptions for delete
  using (user_id = auth.uid());

create or replace function public.message_push_recipient_ids(
  p_conversation_id uuid,
  p_author_id uuid
)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select m.user_id
  from public.conversation_members m
  join public.conversations c on c.id = m.conversation_id
  where c.id = p_conversation_id
    and c.kind in ('direct', 'group')
    and m.user_id <> p_author_id

  union

  select p.id
  from public.profiles p
  join public.conversations c on c.id = p_conversation_id
  where c.kind = 'job'
    and p.active = true
    and p.id <> p_author_id
    and (
      p.app_role in (
        'admin',
        'general_manager',
        'operations_manager',
        'project_manager',
        'estimator',
        'office_manager'
      )
      or exists (
        select 1
        from public.project_assignments a
        where a.project_id = c.project_id
          and a.user_id = p.id
      )
    );
$$;

revoke all on function public.message_push_recipient_ids(uuid, uuid) from public, anon, authenticated;
grant execute on function public.message_push_recipient_ids(uuid, uuid) to service_role;

create or replace function public.notify_message_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  webhook_secret text;
begin
  select s.decrypted_secret
    into webhook_secret
  from vault.decrypted_secrets s
  where s.name = 'message_push_webhook'
  limit 1;

  if webhook_secret is null or webhook_secret = '' then
    return NEW;
  end if;

  perform net.http_post(
    url := 'https://znkucrtehtyoatxfnozw.supabase.co/functions/v1/message-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-message-push-secret', webhook_secret
    ),
    body := jsonb_build_object('messageId', NEW.id)
  );

  return NEW;
exception
  when others then
    return NEW;
end;
$$;

drop trigger if exists messages_notify_push on public.messages;
create trigger messages_notify_push
  after insert on public.messages
  for each row execute function public.notify_message_push();
