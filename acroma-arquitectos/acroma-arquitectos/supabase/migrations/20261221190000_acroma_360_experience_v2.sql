-- ACROMA 360 Experience v2
-- Additive migration: preserves existing public tours and current media URLs.
alter table public.hub_project_tours
  add column if not exists access_mode text not null default 'public'
    check (access_mode in ('public','private_link'));

alter table public.hub_project_tour_scenes
  add column if not exists hotspots jsonb not null default '[]'::jsonb;

alter table public.hub_project_tours
  add column if not exists access_note text not null default '';

create table if not exists public.hub_project_tour_access_links (
  id uuid primary key default gen_random_uuid(),
  tour_id uuid not null references public.hub_project_tours(id) on delete cascade,
  token_hash text not null unique,
  label text not null default 'Acceso de cliente',
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists hub_tour_access_links_tour_idx
  on public.hub_project_tour_access_links(tour_id, created_at desc);
alter table public.hub_project_tour_access_links enable row level security;

drop policy if exists "Authenticated users manage tour access links" on public.hub_project_tour_access_links;
create policy "Authenticated users manage tour access links"
  on public.hub_project_tour_access_links for all to authenticated
  using (auth.uid() is not null) with check (auth.uid() is not null);

-- Private media buckets are provisioned for new private tours.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
 ('acroma-360-private','acroma-360-private',false,52428800,array['image/jpeg','image/png','image/webp']),
 ('acroma-360-plans-private','acroma-360-plans-private',false,20971520,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false;

-- Authenticated Hub users may upload/manage private media. Anonymous users cannot read it.
drop policy if exists "ACROMA authenticated manage private 360 media" on storage.objects;
create policy "ACROMA authenticated manage private 360 media"
on storage.objects for all to authenticated
using (bucket_id in ('acroma-360-private','acroma-360-plans-private'))
with check (bucket_id in ('acroma-360-private','acroma-360-plans-private'));

grant select, insert, update, delete on public.hub_project_tour_access_links to authenticated;
