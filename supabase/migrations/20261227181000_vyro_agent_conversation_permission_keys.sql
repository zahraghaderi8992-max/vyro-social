drop policy if exists "Approved operators manage agent conversations" on public.vyro_agent_conversations;
create policy "Approved operators manage agent conversations" on public.vyro_agent_conversations
for all to authenticated
using (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  or exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid())
    and coalesce((o.permissions->>case when agent_key='ai_support' then 'support' else agent_key end)::boolean,false))
)
with check (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  or exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid())
    and coalesce((o.permissions->>case when agent_key='ai_support' then 'support' else agent_key end)::boolean,false))
);
