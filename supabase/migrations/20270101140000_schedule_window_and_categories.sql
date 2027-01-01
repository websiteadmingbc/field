-- Persist the job schedule window and group milestones by category.

alter table public.projects
  add column if not exists schedule_start_date date,
  add column if not exists schedule_end_date date;

alter table public.job_schedule_milestones
  add column if not exists category text not null default '';

alter table public.job_schedule_milestones
  drop constraint if exists job_schedule_milestones_source_check;

alter table public.job_schedule_milestones
  add constraint job_schedule_milestones_source_check
  check (source in ('manual', 'scope', 'ai'));
