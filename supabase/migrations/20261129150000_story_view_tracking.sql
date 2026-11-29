create table if not exists public.story_views (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  constraint story_views_story_viewer_key unique (story_id, viewer_id)
);
create index if not exists story_views_story_viewed_at_idx on public.story_views(story_id, viewed_at desc);
create index if not exists story_views_viewer_viewed_at_idx on public.story_views(viewer_id, viewed_at desc);
alter table public.story_views enable row level security;
revoke all on public.story_views from public, anon;
grant select, insert, update on public.story_views to authenticated;
drop policy if exists "story viewers record own views" on public.story_views;
create policy "story viewers record own views" on public.story_views
for insert to authenticated
with check (
  viewer_id = (select auth.uid())
  and exists (
    select 1 from public.stories s
    where s.id = story_id
      and s.expires_at > now()
      and s.user_id <> (select auth.uid())
  )
);
drop policy if exists "story viewers refresh own views" on public.story_views;
create policy "story viewers refresh own views" on public.story_views
for update to authenticated
using (viewer_id = (select auth.uid()))
with check (viewer_id = (select auth.uid()));
drop policy if exists "story owners and viewers read views" on public.story_views;
create policy "story owners and viewers read views" on public.story_views
for select to authenticated
using (
  viewer_id = (select auth.uid())
  or exists (
    select 1 from public.stories s
    where s.id = story_id and s.user_id = (select auth.uid())
  )
);