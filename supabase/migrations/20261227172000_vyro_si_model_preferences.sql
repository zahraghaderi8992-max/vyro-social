alter table public.vyro_ai_preferences
  add column if not exists selected_model_id text references public.vyro_ai_model_catalog(id) on delete set null;

insert into public.vyro_ai_model_catalog(id,display_name,provider,capability_tags,tier_minimum,enabled,is_default,endpoint_key)
values ('si-hybrid','SI Hybrid','SI Core',array['chat','reasoning','math','documents'],'free',true,false,'si_hybrid')
on conflict(id) do update set display_name=excluded.display_name,provider=excluded.provider,
 capability_tags=excluded.capability_tags,tier_minimum=excluded.tier_minimum,
 endpoint_key=excluded.endpoint_key,updated_at=now();
