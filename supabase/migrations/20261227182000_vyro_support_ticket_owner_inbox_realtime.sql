drop policy if exists "Approved support operators read tickets" on public.vyro_support_tickets;
create policy "Approved support operators read tickets" on public.vyro_support_tickets
for select to authenticated using (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  or exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid())
    and coalesce((o.permissions->>'support')::boolean,false))
);
alter publication supabase_realtime add table public.vyro_support_tickets;
alter publication supabase_realtime add table public.vyro_agent_jobs;
