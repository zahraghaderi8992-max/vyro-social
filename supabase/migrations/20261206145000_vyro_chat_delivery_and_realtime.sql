-- Idempotent client message IDs allow safe retries after uncertain network failures.
alter table public.conversation_user_settings
  add column if not exists pinned boolean not null default false;
alter table public.messages
  add column if not exists client_message_id uuid;

create unique index if not exists messages_sender_client_message_id_uidx
  on public.messages(sender_id, client_message_id)
  where client_message_id is not null;

-- The client already subscribes to these events to refresh message reactions
-- and pinned-message state. Ensure both tables are included in Postgres Changes.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'message_reactions'
  ) then
    alter publication supabase_realtime add table public.message_reactions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversation_pins'
  ) then
    alter publication supabase_realtime add table public.conversation_pins;
  end if;
end
$$;
