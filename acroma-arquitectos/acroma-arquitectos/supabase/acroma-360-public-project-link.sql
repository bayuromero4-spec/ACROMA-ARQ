-- Link an ACROMA 360 tour to the corresponding public CMS project page.
alter table public.hub_project_tours
  add column if not exists web_project_slug text;

create index if not exists hub_project_tours_web_project_slug_idx
  on public.hub_project_tours(web_project_slug)
  where web_project_slug is not null;
