-- Operational CRM for New Prospect jobs: pipeline, assignment, follow-ups, microsite.

create or replace function public.can_access_crm()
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
        'project_manager'
      )
  );
$$;

revoke all on function public.can_access_crm() from public, anon;
grant execute on function public.can_access_crm() to authenticated;

create table if not exists public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.projects (id) on delete cascade,
  stage text not null default 'new',
  assigned_to uuid references public.profiles (id) on delete set null,
  source text not null default '',
  next_follow_up_at timestamptz,
  follow_up_note text not null default '',
  microsite_url text not null default '',
  microsite_slug text not null default '',
  microsite_headline text not null default '',
  microsite_summary text not null default '',
  microsite_notes text not null default '',
  microsite_published boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint crm_leads_stage_check check (
    stage in ('new', 'contacted', 'site_visit', 'estimating', 'proposal_sent', 'won', 'lost')
  )
);

create index if not exists crm_leads_stage_idx on public.crm_leads (stage);
create index if not exists crm_leads_assigned_idx on public.crm_leads (assigned_to);
create index if not exists crm_leads_follow_up_idx on public.crm_leads (next_follow_up_at);

create table if not exists public.crm_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.crm_leads (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  kind text not null default 'note',
  body text not null,
  created_at timestamptz not null default now(),
  constraint crm_activities_kind_check check (
    kind in ('note', 'call', 'email', 'visit', 'follow_up', 'estimate')
  ),
  constraint crm_activities_body_check check (char_length(btrim(body)) > 0)
);

create index if not exists crm_activities_lead_idx on public.crm_activities (lead_id, created_at desc);

drop trigger if exists crm_leads_set_updated_at on public.crm_leads;
create trigger crm_leads_set_updated_at
  before update on public.crm_leads
  for each row execute function public.set_updated_at();

alter table public.crm_leads enable row level security;
alter table public.crm_activities enable row level security;

drop policy if exists "crm_leads_select" on public.crm_leads;
create policy "crm_leads_select"
  on public.crm_leads for select to authenticated
  using (public.can_access_crm());

drop policy if exists "crm_leads_insert" on public.crm_leads;
create policy "crm_leads_insert"
  on public.crm_leads for insert to authenticated
  with check (public.can_access_crm());

drop policy if exists "crm_leads_update" on public.crm_leads;
create policy "crm_leads_update"
  on public.crm_leads for update to authenticated
  using (public.can_access_crm())
  with check (public.can_access_crm());

drop policy if exists "crm_activities_select" on public.crm_activities;
create policy "crm_activities_select"
  on public.crm_activities for select to authenticated
  using (public.can_access_crm());

drop policy if exists "crm_activities_insert" on public.crm_activities;
create policy "crm_activities_insert"
  on public.crm_activities for insert to authenticated
  with check (public.can_access_crm());

grant select, insert, update on public.crm_leads to authenticated;
grant select, insert on public.crm_activities to authenticated;

create or replace function public.ensure_crm_leads_for_prospects()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted integer := 0;
begin
  if not public.can_access_crm() then
    raise exception 'CRM access required';
  end if;

  insert into public.crm_leads (project_id, created_by)
  select p.id, auth.uid()
  from public.projects p
  where p.status = 'prospect'
    and not exists (
      select 1 from public.crm_leads l where l.project_id = p.id
    );
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

create or replace function public.create_crm_prospect(
  p_name text,
  p_client text,
  p_job_type text,
  p_address text,
  p_city text,
  p_state text,
  p_zip text,
  p_contact_name text,
  p_contact_phone text,
  p_contact_email text,
  p_source text,
  p_assigned_to uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_project_id uuid;
  new_lead_id uuid;
begin
  if not public.can_access_crm() then
    raise exception 'CRM access required';
  end if;
  if btrim(coalesce(p_name, '')) = '' then
    raise exception 'Prospect name is required';
  end if;

  insert into public.projects (
    job_number, name, client, job_type, status, address, city, state, zip, description
  ) values (
    '',
    btrim(p_name),
    btrim(coalesce(p_client, '')),
    coalesce(nullif(btrim(p_job_type), ''), 'General Construction'),
    'prospect',
    btrim(coalesce(p_address, '')),
    btrim(coalesce(p_city, '')),
    coalesce(nullif(btrim(p_state), ''), 'CA'),
    btrim(coalesce(p_zip, '')),
    ''
  )
  returning id into new_project_id;

  if btrim(coalesce(p_contact_name, '')) <> '' then
    insert into public.site_contacts (
      project_id, full_name, contact_role, phone, email, is_primary
    ) values (
      new_project_id,
      btrim(p_contact_name),
      'Customer',
      btrim(coalesce(p_contact_phone, '')),
      nullif(btrim(coalesce(p_contact_email, '')), ''),
      true
    );
  end if;

  insert into public.crm_leads (
    project_id, assigned_to, source, created_by
  ) values (
    new_project_id,
    p_assigned_to,
    btrim(coalesce(p_source, '')),
    auth.uid()
  )
  returning id into new_lead_id;

  insert into public.crm_activities (lead_id, author_id, kind, body)
  values (new_lead_id, auth.uid(), 'note', 'Prospect created in CRM.');

  return new_lead_id;
end;
$$;

revoke all on function public.ensure_crm_leads_for_prospects() from public, anon;
revoke all on function public.create_crm_prospect(text, text, text, text, text, text, text, text, text, text, text, uuid) from public, anon;
grant execute on function public.ensure_crm_leads_for_prospects() to authenticated;
grant execute on function public.create_crm_prospect(text, text, text, text, text, text, text, text, text, text, text, uuid) to authenticated;

drop policy if exists "estimates_select" on public.estimates;
create policy "estimates_select"
  on public.estimates for select to authenticated
  using (
    public.can_view_project(project_id)
    or public.can_access_admin_console()
    or public.can_access_crm()
  );

drop policy if exists "estimate_line_items_select" on public.estimate_line_items;
create policy "estimate_line_items_select"
  on public.estimate_line_items for select to authenticated
  using (
    public.can_access_admin_console()
    or public.can_access_crm()
    or exists (
      select 1 from public.estimates e
      where e.id = estimate_id and public.can_view_project(e.project_id)
    )
  );

drop policy if exists "estimates_write" on public.estimates;
create policy "estimates_write"
  on public.estimates for all to authenticated
  using (public.can_access_admin_console() or public.can_access_crm())
  with check (public.can_access_admin_console() or public.can_access_crm());

drop policy if exists "estimate_line_items_write" on public.estimate_line_items;
create policy "estimate_line_items_write"
  on public.estimate_line_items for all to authenticated
  using (public.can_access_admin_console() or public.can_access_crm())
  with check (public.can_access_admin_console() or public.can_access_crm());
