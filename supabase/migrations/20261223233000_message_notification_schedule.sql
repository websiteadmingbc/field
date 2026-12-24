-- Per-user weekly hours for message push alerts. Messages still arrive in the app.

create table if not exists public.message_notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  timezone text not null default 'America/Los_Angeles',
  schedule_enabled boolean not null default false,
  days jsonb not null default '{
    "sun": {"enabled": true, "allDay": true, "start": "07:00", "end": "18:00"},
    "mon": {"enabled": true, "allDay": true, "start": "07:00", "end": "18:00"},
    "tue": {"enabled": true, "allDay": true, "start": "07:00", "end": "18:00"},
    "wed": {"enabled": true, "allDay": true, "start": "07:00", "end": "18:00"},
    "thu": {"enabled": true, "allDay": true, "start": "07:00", "end": "18:00"},
    "fri": {"enabled": true, "allDay": true, "start": "07:00", "end": "18:00"},
    "sat": {"enabled": true, "allDay": true, "start": "07:00", "end": "18:00"}
  }'::jsonb,
  updated_at timestamptz not null default now(),
  constraint message_notification_preferences_timezone_len
    check (char_length(timezone) between 1 and 64)
);

alter table public.message_notification_preferences enable row level security;

drop policy if exists "Users read own message notification preferences"
  on public.message_notification_preferences;
create policy "Users read own message notification preferences"
  on public.message_notification_preferences
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users insert own message notification preferences"
  on public.message_notification_preferences;
create policy "Users insert own message notification preferences"
  on public.message_notification_preferences
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users update own message notification preferences"
  on public.message_notification_preferences;
create policy "Users update own message notification preferences"
  on public.message_notification_preferences
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update on public.message_notification_preferences to authenticated;
