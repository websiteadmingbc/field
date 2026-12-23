-- Auto-assign sequenced job numbers (GBC-YYNNN) and lock them after save.

create table if not exists public.job_number_counters (
  year integer primary key,
  last_value integer not null default 0
);

alter table public.job_number_counters enable row level security;
revoke all on public.job_number_counters from public, anon, authenticated;

create or replace function public.format_job_number(p_year integer, p_seq integer)
returns text
language sql
immutable
as $$
  select 'GBC-' || lpad((p_year % 100)::text, 2, '0') || lpad(p_seq::text, 3, '0');
$$;

create or replace function public.job_number_year(p_at timestamptz default now())
returns integer
language sql
stable
as $$
  select extract(year from timezone('America/Los_Angeles', p_at))::integer;
$$;

create or replace function public.allocate_next_job_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  yr integer := public.job_number_year(now());
  seq integer;
  candidate text;
begin
  insert into public.job_number_counters (year, last_value)
  values (yr, 0)
  on conflict (year) do nothing;

  loop
    update public.job_number_counters
    set last_value = last_value + 1
    where year = yr
    returning last_value into seq;

    candidate := public.format_job_number(yr, seq);
    exit when not exists (
      select 1 from public.projects where job_number = candidate
    );
  end loop;

  return candidate;
end;
$$;

create or replace function public.peek_next_job_number()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  yr integer := public.job_number_year(now());
  seq integer;
  candidate text;
begin
  select coalesce(last_value, 0) into seq
  from public.job_number_counters
  where year = yr;

  if seq is null then
    seq := 0;
  end if;

  loop
    seq := seq + 1;
    candidate := public.format_job_number(yr, seq);
    exit when not exists (
      select 1 from public.projects where job_number = candidate
    );
  end loop;

  return candidate;
end;
$$;

-- Free the unique constraint, then sequence existing jobs by creation time.
update public.projects
set job_number = 'TMP-' || id::text;

with ordered as (
  select
    id,
    public.job_number_year(created_at) as yr,
    row_number() over (
      partition by public.job_number_year(created_at)
      order by created_at, id
    ) as seq
  from public.projects
)
update public.projects p
set job_number = public.format_job_number(o.yr, o.seq::integer)
from ordered o
where p.id = o.id;

insert into public.job_number_counters (year, last_value)
select yr, max(seq)::integer
from (
  select
    public.job_number_year(created_at) as yr,
    row_number() over (
      partition by public.job_number_year(created_at)
      order by created_at, id
    ) as seq
  from public.projects
) s
group by yr
on conflict (year) do update
set last_value = excluded.last_value;

create or replace function public.assign_project_job_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.job_number := public.allocate_next_job_number();
    return new;
  end if;

  if new.job_number is distinct from old.job_number then
    raise exception 'Job number is assigned automatically and cannot be changed';
  end if;

  return new;
end;
$$;

drop trigger if exists projects_assign_job_number on public.projects;
create trigger projects_assign_job_number
  before insert or update of job_number on public.projects
  for each row execute function public.assign_project_job_number();

revoke all on function public.format_job_number(integer, integer) from public, anon;
revoke all on function public.job_number_year(timestamptz) from public, anon;
revoke all on function public.allocate_next_job_number() from public, anon, authenticated;
revoke all on function public.assign_project_job_number() from public, anon, authenticated;
grant execute on function public.peek_next_job_number() to authenticated;
