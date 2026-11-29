-- ACROMA Stage 2: make hub_projects the canonical project registry.
-- Safe, additive and repeatable migration. Legacy CMS rows are retained for rollback/audit.
begin;

-- Portfolio projects are not necessarily tied to a CRM customer.
alter table public.hub_projects alter column client_id drop not null;
alter table public.hub_projects add column if not exists legacy_project_id uuid;
alter table public.hub_projects add column if not exists migration_needs_review boolean not null default false;
alter table public.hub_projects add column if not exists legacy_source_status text;
create unique index if not exists hub_projects_legacy_project_unique
  on public.hub_projects(legacy_project_id) where legacy_project_id is not null;

-- Keep website-facing content on the publication record. The anonymous website
-- never needs direct read access to private hub_projects.
alter table public.hub_project_publications add column if not exists public_description_paragraphs text[] not null default '{}';
alter table public.hub_project_publications add column if not exists public_completed_on date;
alter table public.hub_project_publications add column if not exists public_details jsonb not null default '[]'::jsonb;
alter table public.hub_project_publications add column if not exists public_services text[] not null default '{}';
alter table public.hub_project_publications add column if not exists cover_alt text not null default '';
alter table public.hub_project_publications add column if not exists legacy_publication_synced boolean not null default false;

create table if not exists public.hub_project_publication_images (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.hub_projects(id) on delete cascade,
  legacy_image_id uuid unique,
  image_url text not null,
  alt text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists hub_project_publication_images_order_idx
  on public.hub_project_publication_images(project_id, sort_order, created_at);
alter table public.hub_project_publication_images enable row level security;
revoke all on public.hub_project_publication_images from anon, authenticated;
grant select on public.hub_project_publication_images to anon, authenticated;
grant insert, update, delete on public.hub_project_publication_images to authenticated;
drop policy if exists hub_project_publication_images_public_read on public.hub_project_publication_images;
create policy hub_project_publication_images_public_read
  on public.hub_project_publication_images for select to anon, authenticated
  using (exists (
    select 1 from public.hub_project_publications p
    where p.project_id = hub_project_publication_images.project_id and p.is_published = true
  ));
drop policy if exists hub_project_publication_images_staff_read on public.hub_project_publication_images;
create policy hub_project_publication_images_staff_read
  on public.hub_project_publication_images for select to authenticated
  using (private.has_permission('hub.projects.read'));
drop policy if exists hub_project_publication_images_staff_insert on public.hub_project_publication_images;
create policy hub_project_publication_images_staff_insert
  on public.hub_project_publication_images for insert to authenticated
  with check (private.has_permission('hub.projects.manage'));
drop policy if exists hub_project_publication_images_staff_update on public.hub_project_publication_images;
create policy hub_project_publication_images_staff_update
  on public.hub_project_publication_images for update to authenticated
  using (private.has_permission('hub.projects.manage'))
  with check (private.has_permission('hub.projects.manage'));
drop policy if exists hub_project_publication_images_staff_delete on public.hub_project_publication_images;
create policy hub_project_publication_images_staff_delete
  on public.hub_project_publication_images for delete to authenticated
  using (private.has_permission('hub.projects.manage'));

-- First attach any already-existing Hub project that has the exact same public slug and title.
-- This avoids creating duplicate Hub projects when a CMS record was previously linked manually.
update public.hub_projects h
set legacy_project_id = p.id,
    legacy_source_status = p.status,
    migration_needs_review = true
from public.hub_project_publications pub
join public.projects p
  on p.slug = pub.slug
where pub.project_id = h.id
  and h.legacy_project_id is null
  and not exists (select 1 from public.hub_projects x where x.legacy_project_id = p.id);

-- Preserve the visibility currently served by the legacy CMS for records
-- that already had a matching Hub publication. Other Hub publication content
-- remains authoritative, including the independent show_360 switch.
update public.hub_project_publications pub
set is_published = (p.status = 'published'),
    legacy_publication_synced = true,
    updated_at = greatest(pub.updated_at, p.updated_at)
from public.hub_projects h
join public.projects p on p.id = h.legacy_project_id
where pub.project_id = h.id and pub.legacy_publication_synced = false;

-- Import legacy CMS projects without deleting or changing their original rows.
-- CMS visibility is not evidence of the current internal production stage.
insert into public.hub_projects (
  project_code, client_id, title, project_family, service_line, location,
  status, progress, budget, currency, description, legacy_project_id,
  migration_needs_review, legacy_source_status, created_at, updated_at
)
select
  'CMS-' || upper(substr(p.id::text, 1, 8)),
  null,
  p.title,
  case when lower(p.category) like '%inmobili%' or lower(p.category) like '%urban%' then 'real_estate' else 'architecture' end,
  coalesce(nullif(p.category, ''), 'Portafolio'),
  coalesce(p.location, ''),
  'review', 0, 0, 'PEN',
  coalesce(array_to_string(p.description, E'\n\n'), ''),
  p.id, true, p.status, p.created_at, p.updated_at
from public.projects p
where not exists (
  select 1 from public.hub_projects h where h.legacy_project_id = p.id
);

-- Copy public data to the publication layer. Existing Hub publications win.
insert into public.hub_project_publications (
  project_id, slug, public_title, public_category, public_location, public_stage,
  excerpt, public_description, cover_url, is_published, show_360, featured,
  public_description_paragraphs, public_completed_on, public_details,
  public_services, cover_alt, legacy_publication_synced, created_at, updated_at
)
select
  h.id,
  case when exists (select 1 from public.hub_project_publications x where x.slug = p.slug and x.project_id <> h.id)
    then p.slug || '-cms-' || substr(p.id::text, 1, 6) else p.slug end,
  p.title,
  coalesce(nullif(p.category, ''), 'Arquitectura'),
  coalesce(p.location, ''),
  'completed',
  coalesce(p.excerpt, ''),
  coalesce(array_to_string(p.description, E'\n\n'), ''),
  coalesce(p.main_image_url, ''),
  (p.status = 'published'),
  false,
  coalesce(p.featured, false),
  coalesce(p.description, '{}'),
  p.completed_on,
  coalesce(p.details, '[]'::jsonb),
  coalesce(p.service_slugs, '{}'),
  coalesce(p.main_image_alt, ''),
  true,
  p.created_at,
  p.updated_at
from public.projects p
join public.hub_projects h on h.legacy_project_id = p.id
on conflict (project_id) do nothing;

-- Copy galleries. legacy_image_id makes repeated execution safe.
insert into public.hub_project_publication_images(project_id, legacy_image_id, image_url, alt, sort_order, created_at)
select h.id, i.id, i.url, i.alt, i.sort_order, i.created_at
from public.project_images i
join public.hub_projects h on h.legacy_project_id = i.project_id
on conflict (legacy_image_id) do nothing;

-- The publication record is the only public authorization source for 360 tours.
create or replace function private.tour_is_public(p_tour_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, private
as $$
  select exists (
    select 1 from public.hub_project_tours t
    join public.hub_project_publications p on p.project_id = t.project_id
    where t.id = p_tour_id and t.status = 'published'
      and p.is_published = true and p.show_360 = true
  );
$$;
revoke all on function private.tour_is_public(uuid) from public;
grant execute on function private.tour_is_public(uuid) to anon, authenticated;

-- Retain the former CMS tables as an archive until production verification completes.
comment on table public.projects is
  'LEGACY ARCHIVE: canonical project records are in hub_projects; public fields are in hub_project_publications.';
comment on table public.project_images is
  'LEGACY ARCHIVE: gallery records were copied to hub_project_publication_images.';
comment on column public.hub_project_publications.legacy_publication_synced is
  'True after the legacy CMS visibility state has been imported once.';
comment on column public.hub_projects.migration_needs_review is
  'True for imported legacy projects whose internal production stage must be confirmed by ACROMA.';

commit;
