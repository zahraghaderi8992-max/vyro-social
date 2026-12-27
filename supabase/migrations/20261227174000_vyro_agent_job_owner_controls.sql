drop policy if exists "Only approved operators can view agent jobs" on public.vyro_agent_jobs;
create policy "Only approved operators can view agent jobs" on public.vyro_agent_jobs
for select to authenticated using (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  or exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid())
    and (coalesce((o.permissions->>'live_kod')::boolean,false) or coalesce((o.permissions->>'edit_sorc')::boolean,false)))
);
drop policy if exists "Owner creates agent jobs" on public.vyro_agent_jobs;
create policy "Owner creates agent jobs" on public.vyro_agent_jobs
for insert to authenticated with check (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  and requested_by=(select auth.uid())
  and (approved_by is null or approved_by=(select auth.uid()))
);
