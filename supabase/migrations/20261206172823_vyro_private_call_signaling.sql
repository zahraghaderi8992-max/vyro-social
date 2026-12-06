-- Private per-user signaling topics for authenticated one-to-one voice/video calls.
-- A sender may publish only to the other member's inbox for the same conversation.
-- A recipient may read only signals addressed to their own authenticated user ID.
drop policy if exists "vyro_call_signals_receive" on realtime.messages;
drop policy if exists "vyro_call_signals_send" on realtime.messages;

create policy "vyro_call_signals_receive"
on realtime.messages
for select
to authenticated
using (
  extension = 'broadcast'
  and (select realtime.topic()) = 'vyro-calls:' || (select auth.uid())::text
  and payload ->> 'to' = (select auth.uid())::text
  and case
    when coalesce(payload ->> 'conversationId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then
      exists (
        select 1 from public.conversation_members recipient
        where recipient.conversation_id = (payload ->> 'conversationId')::uuid
          and recipient.user_id = (select auth.uid())
      )
      and exists (
        select 1 from public.conversation_members sender
        where sender.conversation_id = (payload ->> 'conversationId')::uuid
          and sender.user_id::text = payload ->> 'from'
      )
    else false
  end
);

create policy "vyro_call_signals_send"
on realtime.messages
for insert
to authenticated
with check (
  extension = 'broadcast'
  and (select realtime.topic()) = 'vyro-calls:' || (payload ->> 'to')
  and payload ->> 'from' = (select auth.uid())::text
  and coalesce(payload ->> 'to', '') <> (select auth.uid())::text
  and case
    when coalesce(payload ->> 'conversationId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then
      exists (
        select 1 from public.conversation_members sender
        join public.conversation_members recipient
          on recipient.conversation_id = sender.conversation_id
        where sender.conversation_id = (payload ->> 'conversationId')::uuid
          and sender.user_id = (select auth.uid())
          and recipient.user_id::text = payload ->> 'to'
      )
    else false
  end
);