-- Create a CRM lead when a job is created or flagged as NEW Prospect.
-- Sales staff can also add an existing job that currently has a different status.

create or replace function public.create_crm_lead_for_prospect_job()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'prospect' then
    insert into public.crm_leads (project_id, created_by)
    values (new.id, auth.uid())
    on conflict (project_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists projects_create_crm_lead on public.projects;
create trigger projects_create_crm_lead
  after insert or update of status on public.projects
  for each row execute function public.create_crm_lead_for_prospect_job();

insert into public.crm_leads (project_id)
select p.id
from public.projects p
where p.status = 'prospect'
  and not exists (
    select 1 from public.crm_leads l where l.project_id = p.id
  );

create or replace function public.add_existing_job_to_crm(
  p_project_id uuid,
  p_source text,
  p_assigned_to uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  job_status public.job_status;
  new_lead_id uuid;
begin
  if not public.can_access_crm() then
    raise exception 'CRM access required';
  end if;

  select status into job_status
  from public.projects
  where id = p_project_id;

  if job_status is null then
    raise exception 'Job not found';
  end if;
  if job_status = 'archived' then
    raise exception 'Archived jobs cannot be added to CRM';
  end if;

  if job_status is distinct from 'prospect' then
    update public.projects
    set status = 'prospect'
    where id = p_project_id;
  end if;

  insert into public.crm_leads (project_id, assigned_to, source, created_by)
  values (
    p_project_id,
    p_assigned_to,
    btrim(coalesce(p_source, '')),
    auth.uid()
  )
  on conflict (project_id) do update
    set
      assigned_to = coalesce(excluded.assigned_to, public.crm_leads.assigned_to),
      source = case
        when btrim(excluded.source) <> '' then excluded.source
        else public.crm_leads.source
      end
  returning id into new_lead_id;

  insert into public.crm_activities (lead_id, author_id, kind, body)
  values (new_lead_id, auth.uid(), 'note', 'Job added to CRM as NEW Prospect.');

  return new_lead_id;
end;
$$;

revoke all on function public.create_crm_lead_for_prospect_job() from public, anon, authenticated;
revoke all on function public.add_existing_job_to_crm(uuid, text, uuid) from public, anon;
grant execute on function public.add_existing_job_to_crm(uuid, text, uuid) to authenticated;
