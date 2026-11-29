create or replace function public.vyro_chat_unread_counts()
returns table (conversation_id uuid, unread_count bigint)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select m.conversation_id, count(*)::bigint as unread_count
  from public.messages m
  join public.conversation_members cm
    on cm.conversation_id = m.conversation_id
   and cm.user_id = (select auth.uid())
  left join public.message_reads r
    on r.message_id = m.id
   and r.user_id = (select auth.uid())
  where m.sender_id <> (select auth.uid())
    and r.message_id is null
  group by m.conversation_id;
$$;
revoke all on function public.vyro_chat_unread_counts() from public, anon;
grant execute on function public.vyro_chat_unread_counts() to authenticated;