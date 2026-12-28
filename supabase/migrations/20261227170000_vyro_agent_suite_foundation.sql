-- VYRO SI agent suite foundation.
-- Applies to the existing VYRO Supabase project; SI remains a separate product/repository.

create table if not exists public.vyro_agent_operators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid not null references auth.users(id),
  permissions jsonb not null default '{"support":true,"live_kod":true,"edit_sorc":true}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.vyro_agent_operators enable row level security;
drop policy if exists "Owner manages Vyro agent operators" on public.vyro_agent_operators;
create policy "Owner manages Vyro agent operators" on public.vyro_agent_operators for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner'));
drop policy if exists "Approved operators read own grant" on public.vyro_agent_operators;
create policy "Approved operators read own grant" on public.vyro_agent_operators for select to authenticated
using (user_id=(select auth.uid()));

create table if not exists public.vyro_agent_conversations (
  id uuid primary key default gen_random_uuid(),
  agent_key text not null check (agent_key in ('ai_support','live_kod','edit_sorc')),
  title text not null default 'گفت‌وگوی مالک',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists vyro_agent_conversations_agent_recent_idx on public.vyro_agent_conversations(agent_key, updated_at desc);
alter table public.vyro_agent_conversations enable row level security;
drop policy if exists "Approved operators manage agent conversations" on public.vyro_agent_conversations;
create policy "Approved operators manage agent conversations" on public.vyro_agent_conversations for all to authenticated
using (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  or exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid()) and coalesce((o.permissions->>agent_key)::boolean,false))
)
with check (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  or exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid()) and coalesce((o.permissions->>agent_key)::boolean,false))
);

create table if not exists public.vyro_agent_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.vyro_agent_conversations(id) on delete cascade,
  agent_key text not null check (agent_key in ('ai_support','live_kod','edit_sorc')),
  sender_type text not null check (sender_type in ('owner','agent','system')),
  content text not null check (char_length(content) between 1 and 30000),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists vyro_agent_messages_conversation_idx on public.vyro_agent_messages(conversation_id, created_at);
alter table public.vyro_agent_messages enable row level security;
drop policy if exists "Approved operators manage agent messages" on public.vyro_agent_messages;
create policy "Approved operators manage agent messages" on public.vyro_agent_messages for all to authenticated
using (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  or exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid()) and coalesce((o.permissions->>agent_key)::boolean,false))
)
with check (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  or exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid()) and coalesce((o.permissions->>agent_key)::boolean,false))
);

create table if not exists public.vyro_agent_jobs (
  id uuid primary key default gen_random_uuid(),
  source_agent text not null check (source_agent in ('ai_support','live_kod','owner')),
  target_agent text not null check (target_agent in ('live_kod','edit_sorc')),
  job_type text not null check (job_type in ('bug_fix','feature_change','code_review','support_escalation','maintenance')),
  title text not null check (char_length(title) between 1 and 180),
  prompt text not null check (char_length(prompt) between 1 and 30000),
  status text not null default 'awaiting_owner_approval'
    check (status in ('awaiting_owner_approval','rejected','approved','queued','running','completed','failed','cancelled')),
  requested_by uuid references auth.users(id),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists vyro_agent_jobs_status_recent_idx on public.vyro_agent_jobs(status, created_at desc);
alter table public.vyro_agent_jobs enable row level security;
drop policy if exists "Only approved operators can view agent jobs" on public.vyro_agent_jobs;
create policy "Only approved operators can view agent jobs" on public.vyro_agent_jobs for select to authenticated
using (
  exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner')
  or exists(select 1 from public.vyro_agent_operators o where o.user_id=(select auth.uid()) and coalesce((o.permissions->>'live_kod')::boolean,false))
);
drop policy if exists "Only owner can approve agent jobs" on public.vyro_agent_jobs;
create policy "Only owner can approve agent jobs" on public.vyro_agent_jobs for update to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner') and (approved_by is null or approved_by=(select auth.uid())));

create table if not exists public.vyro_support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid references public.vyro_ai_conversations(id) on delete set null,
  category text not null default 'general',
  subject text not null check (char_length(subject) between 1 and 180),
  description text not null check (char_length(description) between 1 and 12000),
  status text not null default 'received'
    check (status in ('received','under_review','waiting_owner','approved','rejected','in_progress','resolved','closed')),
  routed_to text check (routed_to in ('ai_support','live_kod','edit_sorc')),
  owner_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists vyro_support_tickets_user_recent_idx on public.vyro_support_tickets(user_id, created_at desc);
alter table public.vyro_support_tickets enable row level security;
drop policy if exists "Users read own support tickets" on public.vyro_support_tickets;
create policy "Users read own support tickets" on public.vyro_support_tickets for select to authenticated using (user_id=(select auth.uid()));
drop policy if exists "Users create own support tickets" on public.vyro_support_tickets;
create policy "Users create own support tickets" on public.vyro_support_tickets for insert to authenticated with check (user_id=(select auth.uid()));
drop policy if exists "Owner manages support tickets" on public.vyro_support_tickets;
create policy "Owner manages support tickets" on public.vyro_support_tickets for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner'));

create table if not exists public.vyro_ai_model_catalog (
  id text primary key,
  display_name text not null,
  provider text not null,
  capability_tags text[] not null default '{}',
  tier_minimum text not null default 'free' check (tier_minimum in ('free','pro','proplus')),
  enabled boolean not null default false,
  is_default boolean not null default false,
  endpoint_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.vyro_ai_model_catalog enable row level security;
drop policy if exists "Users can read enabled model catalog" on public.vyro_ai_model_catalog;
create policy "Users can read enabled model catalog" on public.vyro_ai_model_catalog for select to authenticated using (enabled=true);
drop policy if exists "Owner manages model catalog" on public.vyro_ai_model_catalog;
create policy "Owner manages model catalog" on public.vyro_ai_model_catalog for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner'));

grant select on public.vyro_ai_model_catalog to authenticated;
grant select, insert, update, delete on public.vyro_agent_conversations, public.vyro_agent_messages to authenticated;
grant select, insert, update on public.vyro_agent_jobs to authenticated;
grant select, insert, update on public.vyro_support_tickets to authenticated;
grant select on public.vyro_agent_operators to authenticated;
