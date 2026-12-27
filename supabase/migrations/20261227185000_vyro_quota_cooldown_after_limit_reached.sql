-- Quota cooldown starts when the user consumes the final allowed unit,
-- not at first use of the period.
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
  values(v_user,p_kind,v_tier,now(),now(),0,now()) on conflict(user_id,kind) do nothing;
  select * into v_row from public.vyro_ai_quota_windows where user_id=v_user and kind=p_kind for update;
  if v_row.used >= v_limit and v_row.reset_at > now() then
    return jsonb_build_object('allowed',false,'tier',v_tier,'limit',v_limit,'used',v_row.used,'remaining',0,
      'window_hours',case when v_tier='free' then 24 else 48 end,'reset_at',v_row.reset_at);
  end if;
  if v_row.used >= v_limit and v_row.reset_at <= now() then
    update public.vyro_ai_quota_windows set tier=v_tier,window_started_at=now(),reset_at=now(),used=0,updated_at=now()
    where user_id=v_user and kind=p_kind returning * into v_row;
  end if;
  update public.vyro_ai_quota_windows
    set tier=v_tier,used=used+1,reset_at=case when used+1 >= v_limit then now()+v_duration else now() end,updated_at=now()
    where user_id=v_user and kind=p_kind returning * into v_row;
  return jsonb_build_object('allowed',true,'tier',v_tier,'limit',v_limit,'used',v_row.used,
    'remaining',greatest(v_limit-v_row.used,0),'window_hours',case when v_tier='free' then 24 else 48 end,
    'reset_at',case when v_row.used >= v_limit then v_row.reset_at else null end);
end;
$$;
