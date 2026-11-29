create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists public.anonymous_support_messages (
  id uuid primary key default gen_random_uuid(),
  content text not null check (char_length(btrim(content)) between 1 and 4000),
  category text not null default 'general' check (category in ('general','account','security','bug','suggestion')),
  status text not null default 'open' check (status in ('open','replied','closed')),
  admin_reply text,
  reply_by uuid references auth.users(id) on delete set null,
  replied_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists private.anonymous_support_message_owners (
  message_id uuid primary key references public.anonymous_support_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists anonymous_support_messages_created_at_idx on public.anonymous_support_messages(created_at desc);
create index if not exists anonymous_support_message_owners_user_id_idx on private.anonymous_support_message_owners(user_id, created_at desc);

alter table public.anonymous_support_messages enable row level security;
alter table private.anonymous_support_message_owners enable row level security;

revoke all on public.anonymous_support_messages from public, anon, authenticated;
grant select on public.anonymous_support_messages to authenticated;
drop policy if exists "Admins can read anonymous support messages" on public.anonymous_support_messages;
create policy "Admins can read anonymous support messages" on public.anonymous_support_messages
for select to authenticated using (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('owner','admin'))
);

revoke all on private.anonymous_support_message_owners from public, anon, authenticated;
grant all on private.anonymous_support_message_owners to service_role;
