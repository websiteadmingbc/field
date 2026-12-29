-- Allow CRM users to delete activity cards on a prospect lead.

drop policy if exists "crm_activities_delete" on public.crm_activities;
create policy "crm_activities_delete"
  on public.crm_activities for delete to authenticated
  using (public.can_access_crm());

grant delete on public.crm_activities to authenticated;
