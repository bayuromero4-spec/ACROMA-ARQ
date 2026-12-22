-- Keep private tour metadata out of anonymous PostgREST reads.
drop policy if exists hub_tours_read_published on public.hub_project_tours;
create policy hub_tours_read_published
on public.hub_project_tours
for select to anon, authenticated
using (
  (status = 'published' and access_mode = 'public')
  or (select auth.uid()) is not null
);

drop policy if exists "Public reads plans for published tours" on public.hub_project_tour_plans;
create policy "Public reads plans for published tours"
on public.hub_project_tour_plans
for select to anon, authenticated
using (
  exists (
    select 1 from public.hub_project_tours t
    where t.id = hub_project_tour_plans.tour_id
      and t.status = 'published'
      and t.access_mode = 'public'
  )
);

drop policy if exists hub_tour_scenes_read_published on public.hub_project_tour_scenes;
create policy hub_tour_scenes_read_published
on public.hub_project_tour_scenes
for select to anon, authenticated
using (
  exists (
    select 1 from public.hub_project_tours t
    where t.id = hub_project_tour_scenes.tour_id
      and t.status = 'published'
      and t.access_mode = 'public'
  )
);
