alter table public.vyro_agent_operators
alter column permissions set default '{"support":true,"live_kod":false,"edit_sorc":false}'::jsonb;