-- Per-job photo groups, plus photo name/group edits after upload.

create table public.photo_groups (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint photo_groups_name_not_blank check (length(btrim(name)) > 0)
);

create unique index photo_groups_project_name_uidx
  on public.photo_groups (project_id, lower(btrim(name)));

create index photo_groups_project_idx on public.photo_groups (project_id);

alter table public.photos
  add column if not exists group_id uuid references public.photo_groups (id) on delete set null;

create index if not exists photos_group_idx on public.photos (group_id);

create or replace function public.photos_group_matches_project()
returns trigger
language plpgsql
as $$
begin
  if new.group_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.photo_groups g
    where g.id = new.group_id
      and g.project_id = new.project_id
  ) then
    raise exception 'Photo group must belong to the same job';
  end if;

  return new;
end;
$$;

drop trigger if exists photos_group_matches_project on public.photos;
create trigger photos_group_matches_project
  before insert or update of group_id, project_id on public.photos
  for each row execute function public.photos_group_matches_project();

alter table public.photo_groups enable row level security;

create policy "photo_groups_select"
  on public.photo_groups for select
  to authenticated
  using (public.can_view_project(project_id));

create policy "photo_groups_insert"
  on public.photo_groups for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and (
      public.is_admin_or_pm()
      or public.is_assigned_to_project(project_id)
    )
  );

create policy "photo_groups_update"
  on public.photo_groups for update
  to authenticated
  using (
    public.is_admin_or_pm()
    or created_by = auth.uid()
  )
  with check (
    public.is_admin_or_pm()
    or created_by = auth.uid()
  );

create policy "photo_groups_delete"
  on public.photo_groups for delete
  to authenticated
  using (
    public.is_admin_or_pm()
    or created_by = auth.uid()
  );

create policy "photos_update"
  on public.photos for update
  to authenticated
  using (
    author_id = auth.uid()
    or public.can_manage_project(project_id)
  )
  with check (
    public.can_view_project(project_id)
    and (
      author_id = auth.uid()
      or public.can_manage_project(project_id)
    )
  );
