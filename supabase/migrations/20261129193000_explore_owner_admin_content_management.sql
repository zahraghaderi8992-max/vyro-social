drop policy if exists "posts admins update" on public.posts;
create policy "posts admins update" on public.posts for update to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('owner','admin')))
with check (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('owner','admin')));
drop policy if exists "posts admins delete" on public.posts;
create policy "posts admins delete" on public.posts for delete to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('owner','admin')));
drop policy if exists "stories owners update" on public.stories;
create policy "stories owners update" on public.stories for update to authenticated
using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
drop policy if exists "stories admins update" on public.stories;
create policy "stories admins update" on public.stories for update to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('owner','admin')))
with check (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('owner','admin')));
drop policy if exists "stories admins delete" on public.stories;
create policy "stories admins delete" on public.stories for delete to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('owner','admin')));
drop policy if exists "posts admins delete storage" on storage.objects;
create policy "posts admins delete storage" on storage.objects for delete to authenticated
using (bucket_id='posts' and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('owner','admin')));