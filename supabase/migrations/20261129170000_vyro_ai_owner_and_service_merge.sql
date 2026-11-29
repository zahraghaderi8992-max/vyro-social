-- Merge the legacy status-only chat into the single Code Live conversation and enforce owner bypass server-side.
update public.vyro_ai_conversations set service = 'code' where service = 'status';

insert into public.vyro_ai_daily_usage(user_id, usage_date, service, kind, request_count, updated_at)
select user_id, usage_date, 'code', kind, sum(request_count), max(updated_at)
from public.vyro_ai_daily_usage
where service = 'status'
group by user_id, usage_date, kind
on conflict (user_id, usage_date, service, kind)
do update set request_count = public.vyro_ai_daily_usage.request_count + excluded.request_count,
              updated_at = greatest(public.vyro_ai_daily_usage.updated_at, excluded.updated_at);
delete from public.vyro_ai_daily_usage where service = 'status';

alter table public.vyro_ai_conversations drop constraint if exists vyro_ai_conversations_service_check;
alter table public.vyro_ai_conversations add constraint vyro_ai_conversations_service_check
  check (service in ('assistant','support','code'));
alter table public.vyro_ai_daily_usage drop constraint if exists vyro_ai_daily_usage_service_check;
alter table public.vyro_ai_daily_usage add constraint vyro_ai_daily_usage_service_check
  check (service in ('assistant','support','code'));

create or replace function public.vyro_consume_ai_quota(p_service text, p_kind text default 'message')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_role text := 'user';
  v_tier text := lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'vyro_tier', 'free'));
  v_limit integer;
  v_count integer;
  v_today date := (now() at time zone 'utc')::date;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_service is null or p_service not in ('assistant','support','code') then raise exception 'Invalid AI service' using errcode = '22023'; end if;
  if p_kind is null or p_kind not in ('message','image','upload') then raise exception 'Invalid AI usage kind' using errcode = '22023'; end if;

  select role into v_role from public.profiles where id = v_user;
  if v_role = 'owner' then
    return jsonb_build_object('allowed', true, 'tier', 'owner', 'unlimited', true,
      'limit', null, 'used', 0, 'remaining', null, 'reset_at', null);
  end if;

  if v_tier in ('pro','proplus') then v_tier := 'proplus'; end if;
  if v_tier not in ('plus','proplus') then v_tier := 'free'; end if;

  if p_kind = 'image' then v_limit := case v_tier when 'proplus' then 60 when 'plus' then 15 else 2 end;
  elsif p_kind = 'upload' then v_limit := case v_tier when 'proplus' then 100 when 'plus' then 30 else 5 end;
  else
    v_limit := case p_service
      when 'assistant' then case v_tier when 'proplus' then 400 when 'plus' then 120 else 25 end
      when 'support' then case v_tier when 'proplus' then 250 when 'plus' then 80 else 25 end
      when 'code' then case v_tier when 'proplus' then 200 when 'plus' then 60 else 8 end
      else 0 end;
  end if;

  insert into public.vyro_ai_daily_usage(user_id, usage_date, service, kind, request_count, updated_at)
  values (v_user, v_today, p_service, p_kind, 1, now())
  on conflict (user_id, usage_date, service, kind)
  do update set request_count = public.vyro_ai_daily_usage.request_count + 1, updated_at = now()
  where public.vyro_ai_daily_usage.request_count < v_limit
  returning request_count into v_count;

  if v_count is null then
    select request_count into v_count from public.vyro_ai_daily_usage
      where user_id = v_user and usage_date = v_today and service = p_service and kind = p_kind;
    return jsonb_build_object('allowed', false, 'tier', v_tier, 'limit', v_limit,
      'used', coalesce(v_count,0), 'remaining', 0, 'reset_at', ((v_today + 1)::timestamp at time zone 'utc'));
  end if;
  return jsonb_build_object('allowed', true, 'tier', v_tier, 'limit', v_limit,
    'used', v_count, 'remaining', greatest(v_limit - v_count,0),
    'reset_at', ((v_today + 1)::timestamp at time zone 'utc'));
end;
$$;

revoke all on function public.vyro_consume_ai_quota(text,text) from public, anon;
grant execute on function public.vyro_consume_ai_quota(text,text) to authenticated;
