-- 24h Free / 48h paid quota windows for VYRO's SI-backed assistant.
-- Messages are unlimited on all tiers; uploads and generated media use separate counters.

create schema if not exists private;
create table if not exists public.vyro_ai_quota_windows (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('image','upload','file_generation')),
  tier text not null check (tier in ('free','pro','proplus')),
  window_started_at timestamptz not null default now(),
  reset_at timestamptz not null,
  used integer not null default 0 check (used >= 0),
  updated_at timestamptz not null default now(),
  primary key(user_id, kind)
);
alter table public.vyro_ai_quota_windows enable row level security;
drop policy if exists "Users read own Vyro quota windows" on public.vyro_ai_quota_windows;
create policy "Users read own Vyro quota windows" on public.vyro_ai_quota_windows
for select to authenticated using (user_id=(select auth.uid()));
grant select on public.vyro_ai_quota_windows to authenticated;
revoke insert, update, delete on public.vyro_ai_quota_windows from anon, authenticated;

create or replace function private.consume_vyro_ai_quota(p_service text, p_kind text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_tier text := lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'vyro_tier', 'free'));
  v_limit integer;
  v_duration interval;
  v_row public.vyro_ai_quota_windows%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_service not in ('assistant','support','code','status') then raise exception 'Invalid AI service' using errcode='22023'; end if;
  if p_kind not in ('message','image','upload','file_generation') then raise exception 'Invalid AI usage kind' using errcode='22023'; end if;
  if v_tier in ('owner','admin') then
    return jsonb_build_object('allowed',true,'tier','owner','unlimited',true,'limit',null,'used',0,'remaining',null,'reset_at',null);
  end if;
  if v_tier in ('pro','plus') then v_tier := 'pro'; elsif v_tier='proplus' then v_tier := 'proplus'; else v_tier := 'free'; end if;
  if p_kind='message' then
    return jsonb_build_object('allowed',true,'tier',v_tier,'unlimited',true,'limit',null,'used',0,'remaining',null,'reset_at',null);
  elsif p_kind='image' then
    v_limit := case v_tier when 'proplus' then 70 when 'pro' then 20 else 5 end;
  elsif p_kind='upload' then
    v_limit := case v_tier when 'proplus' then 50 when 'pro' then 10 else 4 end;
  else
    v_limit := case v_tier when 'free' then 10 else 2147483647 end;
  end if;
  v_duration := case when v_tier='free' then interval '24 hours' else interval '48 hours' end;
  insert into public.vyro_ai_quota_windows(user_id,kind,tier,window_started_at,reset_at,used,updated_at)
  values(v_user,p_kind,v_tier,now(),now()+v_duration,0,now()) on conflict(user_id,kind) do nothing;
  select * into v_row from public.vyro_ai_quota_windows where user_id=v_user and kind=p_kind for update;
  if v_row.reset_at <= now() then
    update public.vyro_ai_quota_windows set tier=v_tier,window_started_at=now(),reset_at=now()+v_duration,used=0,updated_at=now()
    where user_id=v_user and kind=p_kind returning * into v_row;
  else
    update public.vyro_ai_quota_windows set tier=v_tier,reset_at=v_row.window_started_at+v_duration,updated_at=now()
    where user_id=v_user and kind=p_kind returning * into v_row;
  end if;
  if v_row.used >= v_limit then
    return jsonb_build_object('allowed',false,'tier',v_tier,'limit',v_limit,'used',v_row.used,'remaining',0,
      'window_hours',case when v_tier='free' then 24 else 48 end,'reset_at',v_row.reset_at);
  end if;
  update public.vyro_ai_quota_windows set used=used+1,updated_at=now()
  where user_id=v_user and kind=p_kind returning * into v_row;
  return jsonb_build_object('allowed',true,'tier',v_tier,'limit',v_limit,'used',v_row.used,
    'remaining',greatest(v_limit-v_row.used,0),'window_hours',case when v_tier='free' then 24 else 48 end,'reset_at',v_row.reset_at);
end;
$$;
revoke all on function private.consume_vyro_ai_quota(text,text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.consume_vyro_ai_quota(text,text) to authenticated;
create or replace function public.vyro_consume_ai_quota(p_service text,p_kind text default 'message')
returns jsonb language sql security invoker set search_path = '' as $$
  select private.consume_vyro_ai_quota(p_service,p_kind);
$$;
revoke all on function public.vyro_consume_ai_quota(text,text) from public, anon;
grant execute on function public.vyro_consume_ai_quota(text,text) to authenticated;

insert into public.vyro_ai_model_catalog(id,display_name,provider,capability_tags,tier_minimum,enabled,is_default,endpoint_key)
values
 ('cf-llama-fast','SI Fast','Cloudflare Workers AI',array['chat','general','fast'],'free',true,true,'llama_fast'),
 ('cf-llama-strong','SI Reasoning','Cloudflare Workers AI',array['chat','reasoning','coding'],'pro',true,false,'llama_strong'),
 ('cf-flux-image','FLUX Image','Cloudflare Workers AI',array['image'],'free',true,false,'flux_image'),
 ('openai-gpt','GPT family','OpenAI',array['chat','reasoning','coding'],'pro',false,false,'openai'),
 ('google-gemini','Gemini family','Google',array['chat','image','video'],'pro',false,false,'google'),
 ('deepseek-chat','DeepSeek','DeepSeek',array['chat','coding','reasoning','files'],'pro',false,false,'deepseek'),
 ('anthropic-claude','Claude family','Anthropic',array['chat','reasoning','coding','files'],'pro',false,false,'anthropic'),
 ('openrouter-multi','OpenRouter catalog','OpenRouter',array['chat','image','video','files'],'proplus',false,false,'openrouter')
on conflict(id) do update set display_name=excluded.display_name,provider=excluded.provider,capability_tags=excluded.capability_tags,
tier_minimum=excluded.tier_minimum,endpoint_key=excluded.endpoint_key,updated_at=now();
