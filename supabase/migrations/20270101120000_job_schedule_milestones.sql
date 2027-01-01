-- Job schedule milestones for the Operations job Schedule tab and field job view.

create table if not exists public.job_schedule_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null,
  notes text not null default '',
  start_date date not null,
  end_date date not null,
  status text not null default 'not_started',
  sort_order integer not null default 0,
  source text not null default 'manual',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_schedule_milestones_title_check check (char_length(btrim(title)) > 0),
  constraint job_schedule_milestones_dates_check check (end_date >= start_date),
  constraint job_schedule_milestones_status_check check (
    status in ('not_started', 'in_progress', 'completed', 'on_hold')
  ),
  constraint job_schedule_milestones_source_check check (source in ('manual', 'scope'))
);

create index if not exists job_schedule_milestones_project_idx
  on public.job_schedule_milestones (project_id, start_date, sort_order);

drop trigger if exists job_schedule_milestones_set_updated_at on public.job_schedule_milestones;
create trigger job_schedule_milestones_set_updated_at
  before update on public.job_schedule_milestones
  for each row execute function public.set_updated_at();

alter table public.job_schedule_milestones enable row level security;

drop policy if exists "job_schedule_milestones_select" on public.job_schedule_milestones;
create policy "job_schedule_milestones_select"
  on public.job_schedule_milestones for select to authenticated
  using (public.can_view_project(project_id) or public.can_access_admin_console());

drop policy if exists "job_schedule_milestones_insert" on public.job_schedule_milestones;
create policy "job_schedule_milestones_insert"
  on public.job_schedule_milestones for insert to authenticated
  with check (public.can_view_project(project_id) or public.can_access_admin_console());

drop policy if exists "job_schedule_milestones_update" on public.job_schedule_milestones;
create policy "job_schedule_milestones_update"
  on public.job_schedule_milestones for update to authenticated
  using (public.can_view_project(project_id) or public.can_access_admin_console())
  with check (public.can_view_project(project_id) or public.can_access_admin_console());

drop policy if exists "job_schedule_milestones_delete" on public.job_schedule_milestones;
create policy "job_schedule_milestones_delete"
  on public.job_schedule_milestones for delete to authenticated
  using (public.can_access_admin_console() or public.is_admin_or_pm());

grant select, insert, update, delete on public.job_schedule_milestones to authenticated;
