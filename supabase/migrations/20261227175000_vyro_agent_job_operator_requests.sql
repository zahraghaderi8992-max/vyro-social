drop policy if exists "Owner creates agent jobs" on public.vyro_agent_jobs;
drop policy if exists "Approved operators create agent jobs" on public.vyro_agent_jobs;
create policy "Approved operators create agent jobs" on public.vyro_agent_jobs
for insert to authenticated with check (
  requested_by=(select auth.uid())
  and (
    (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
      and (approved_by is null or approved_by=(select auth.uid())))
    or
    (exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid())
      and coalesce((o.permissions->>'edit_sorc')::boolean,false))
      and status='awaiting_owner_approval' and approved_by is null and approved_at is null)
  )
);
