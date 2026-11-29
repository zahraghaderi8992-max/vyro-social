create table if not exists public.anonymous_support_message_owners (
 message_id uuid primary key references public.anonymous_support_messages(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create index if not exists anonymous_support_message_owners_user_id_idx on public.anonymous_support_message_owners(user_id, created_at desc);
alter table public.anonymous_support_message_owners enable row level security;
revoke all on public.anonymous_support_message_owners from public, anon, authenticated;
grant all on public.anonymous_support_message_owners to service_role;
drop table if exists private.anonymous_support_message_owners;