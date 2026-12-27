drop policy if exists "Only approved operators can view agent jobs" on public.vyro_agent_jobs;
create policy "Operators view only assigned agent jobs" on public.vyro_agent_jobs
for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'owner'
  )
  or exists (
    select 1 from public.vyro_agent_operators o
    where o.user_id = (select auth.uid())
      and (
        (
          (vyro_agent_jobs.target_agent = 'live_kod' or vyro_agent_jobs.source_agent = 'live_kod')
          and coalesce((o.permissions ->> 'live_kod')::boolean, false)
        )
        or
        (
          vyro_agent_jobs.target_agent = 'edit_sorc'
          and coalesce((o.permissions ->> 'edit_sorc')::boolean, false)
        )
      )
  )
);