drop policy if exists "Approved operators manage agent messages" on public.vyro_agent_messages;
drop policy if exists "Approved operators read agent messages" on public.vyro_agent_messages;
drop policy if exists "Owner and agents insert authorized messages" on public.vyro_agent_messages;
create policy "Approved operators read agent messages" on public.vyro_agent_messages
for select to authenticated using (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  or exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid())
    and coalesce((o.permissions->>case when agent_key='ai_support' then 'support' else agent_key end)::boolean,false))
);
create policy "Owner and agents insert authorized messages" on public.vyro_agent_messages
for insert to authenticated with check (
  (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner') and sender_type in ('owner','agent','system'))
  or
  (sender_type in ('operator','agent','system') and exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid())
    and coalesce((o.permissions->>case when agent_key='ai_support' then 'support' else agent_key end)::boolean,false)))
);
drop policy if exists "Owner manages agent messages" on public.vyro_agent_messages;
create policy "Owner manages agent messages" on public.vyro_agent_messages
for update to authenticated using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner'));
create policy "Owner deletes agent messages" on public.vyro_agent_messages
for delete to authenticated using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner'));
