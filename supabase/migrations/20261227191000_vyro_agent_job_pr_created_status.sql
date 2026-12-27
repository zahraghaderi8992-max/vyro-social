alter table public.vyro_agent_jobs drop constraint if exists vyro_agent_jobs_status_check;
alter table public.vyro_agent_jobs add constraint vyro_agent_jobs_status_check
check (status in ('awaiting_owner_approval','rejected','approved','queued','running','pr_created','completed','failed','cancelled'));
