
-- RLS policies call these private helpers, so authenticated clients need schema
-- usage (the schema remains outside the normal exposed PostgREST schemas).
grant usage on schema private to authenticated;

-- The creator check must see the conversation inserted earlier in the same RPC.
create or replace function private.vyro_is_conversation_creator(p_conversation_id uuid)
returns boolean
language sql
volatile
security definer
set search_path = pg_catalog, public, auth
as $$
  select auth.uid() is not null and exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id and c.created_by = auth.uid()
  );
$$;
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

-- Create a conversation and its membership rows atomically. Private chats are
-- serialized by a pair lock to prevent duplicate threads from simultaneous taps.
create or replace function public.vyro_create_conversation(
  p_type text,
  p_title text,
  p_member_ids uuid[] default '{}'::uuid[]
)
returns table(id uuid,type text,title text,created_at timestamptz,created_by uuid)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_other_id uuid;
  v_conversation public.conversations%rowtype;
  v_members uuid[];
  v_other_count integer;
begin
  if v_user_id is null then
    raise exception 'برای ساخت گفتگو باید وارد حساب شوی.' using errcode = '42501';
  end if;
  if p_type not in ('private','group','channel') then
    raise exception 'نوع گفتگو معتبر نیست.' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p_title,'')),'') is null then
    raise exception 'عنوان گفتگو نمی‌تواند خالی باشد.' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct member_id), '{}'::uuid[])
    into v_members
  from unnest(coalesce(p_member_ids, '{}'::uuid[])) as member_id
  where member_id is not null and member_id <> v_user_id;

  if p_type = 'private' then
    select count(*), min(member_id::text)::uuid
      into v_other_count, v_other_id
    from unnest(v_members) as member_id;
    if v_other_count <> 1 then
      raise exception 'گفتگوی خصوصی باید دقیقاً یک مخاطب دیگر داشته باشد.' using errcode = '22023';
    end if;

    perform pg_advisory_xact_lock(
      hashtextextended(least(v_user_id::text,v_other_id::text)||':'||greatest(v_user_id::text,v_other_id::text),0)
    );

    select c.* into v_conversation
    from public.conversations c
    where c.type='private'
      and exists (select 1 from public.conversation_members cm where cm.conversation_id=c.id and cm.user_id=v_user_id)
      and exists (select 1 from public.conversation_members cm where cm.conversation_id=c.id and cm.user_id=v_other_id)
      and (select count(*) from public.conversation_members cm where cm.conversation_id=c.id)=2
    order by c.created_at desc
    limit 1;

    if found then
      return query select v_conversation.id,v_conversation.type,v_conversation.title,v_conversation.created_at,v_conversation.created_by;
      return;
    end if;
  elsif p_type='group' and cardinality(v_members)=0 then
    raise exception 'برای ساخت گروه حداقل یک عضو دیگر لازم است.' using errcode = '22023';
  end if;

  insert into public.conversations(type,title,created_by)
  values(p_type,btrim(p_title),v_user_id)
  returning * into v_conversation;

  insert into public.conversation_members(conversation_id,user_id)
  select v_conversation.id,member_id
  from unnest(array_append(v_members,v_user_id)) as member_id;

  return query select v_conversation.id,v_conversation.type,v_conversation.title,v_conversation.created_at,v_conversation.created_by;
end;
$$;
revoke all on function public.vyro_create_conversation(text,text,uuid[]) from public, anon;
grant execute on function public.vyro_create_conversation(text,text,uuid[]) to authenticated;

-- Return one latest message per conversation in one authenticated, RLS-aware query.
create or replace function public.vyro_chat_latest_messages()
returns table(
  conversation_id uuid,
  id uuid,
  sender_id uuid,
  content text,
  file_url text,
  message_type text,
  created_at timestamptz,
  client_message_id uuid
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select distinct on (m.conversation_id)
    m.conversation_id,m.id,m.sender_id,m.content,m.file_url,m.message_type,m.created_at,m.client_message_id
  from public.messages m
  join public.conversation_members cm on cm.conversation_id=m.conversation_id
  where cm.user_id=(select auth.uid())
  order by m.conversation_id,m.created_at desc,m.id desc;
$$;
revoke all on function public.vyro_chat_latest_messages() from public, anon;
grant execute on function public.vyro_chat_latest_messages() to authenticated;
